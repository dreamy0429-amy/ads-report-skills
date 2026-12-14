"""首次配置页面和 WorkBuddy 的固定启动入口。"""

import json
import os
import re
import shutil
import subprocess
import sys
import time
import webbrowser
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from secrets import token_urlsafe
from string import Template
from tempfile import NamedTemporaryFile
from threading import Lock
from urllib.parse import parse_qs, urlsplit

SKILL = Path(__file__).resolve().parents[1]
APP_DATA = Path(os.environ.get("LOCALAPPDATA") or Path.home())
LOCAL = APP_DATA / "WorkBuddy-Google-Ads"
SETTINGS = LOCAL / "extension-settings.json"
EXTENSION = "mmlmfjhmonkocbjadbfplnigmagldckm"
EXTENSION_STORE = f"https://chromewebstore.google.com/detail/playwright-extension/{EXTENSION}"
GOOGLE_ADS = "https://ads.google.com/"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def chrome_profiles():
    chrome = APP_DATA / "Google" / "Chrome" / "User Data"
    return sorted(
        profile.name for profile in chrome.glob("*")
        if re.fullmatch(r"Default|Profile \d+", profile.name)
        and (profile / "Extensions" / EXTENSION).is_dir()
    )


def open_chrome(url, profile=None):
    candidates = [
        Path(directory) / "Google/Chrome/Application/chrome.exe"
        for directory in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), APP_DATA)
        if directory
    ]
    chrome = next((path for path in candidates if path.is_file()), shutil.which("chrome"))
    if not chrome:
        raise ValueError("未找到 Google Chrome。请先安装 Chrome，再让 WorkBuddy 重新打开配置。")
    arguments = [f"--profile-directory={profile}"] if profile else []
    subprocess.Popen([chrome, *arguments, url], close_fds=True)


def check_settings(customer=None):
    try:
        settings = read_json(SETTINGS)
        profile = settings["chromeProfile"]
        if profile not in chrome_profiles():
            print("需要配置：保存的 Chrome 配置中没有检测到 Playwright 扩展。")
            return 2
        accounts = settings["accounts"]
        if not accounts or (customer and customer not in accounts):
            print("需要配置：请添加目标 Google Ads 子账户。")
            return 2
        account = customer or next(iter(accounts))
        validate_fields(profile, settings["token"], account, accounts[account])
        if not all(Path(settings[key]).is_file() for key in ("node", "python")):
            print("需要配置：请重新准备本机运行环境。")
            return 2
        if not (Path(settings["runtime"]) / "node_modules/playwright-core/package.json").is_file():
            print("需要配置：请重新准备 Playwright 依赖。")
            return 2
    except (OSError, KeyError, TypeError, ValueError):
        print("需要配置：请让 WorkBuddy 打开本机配置页面。")
        return 2
    print("本机配置已就绪。登录状态将在连接 Google Ads 时核验。")
    return 0


def open_login(customer=None):
    profile = None
    url = GOOGLE_ADS
    if SETTINGS.is_file():
        settings = read_json(SETTINGS)
        profile = settings.get("chromeProfile")
        if not isinstance(profile, str) or not re.fullmatch(r"Default|Profile \d+", profile):
            profile = None
        if customer and profile:
            account_url = settings.get("accounts", {}).get(customer)
            if account_url:
                # 只使用通过来源验证的 Google Ads 网址。
                validate_fields(profile, settings.get("token", ""), customer, account_url)
                url = account_url
    open_chrome(url, profile)


def normalize_token(value):
    # 扩展的复制按钮会把变量名与令牌一起复制。
    token = value.strip().removeprefix("PLAYWRIGHT_MCP_EXTENSION_TOKEN=").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise ValueError("请从 Playwright 扩展的 Manage clients 页面重新复制令牌。")
    return token


def validate_fields(profile, token, customer, url):
    if not re.fullmatch(r"Default|Profile \d+", profile):
        raise ValueError("请选择安装了 Playwright 扩展的 Chrome 配置。")
    normalize_token(token)
    if not re.fullmatch(r"\d{3}-\d{3}-\d{4}", customer):
        raise ValueError("客户号的格式应为 123-456-7890。")
    parsed = urlsplit(url)
    ocid = parse_qs(parsed.query).get("ocid", [])
    if (parsed.scheme != "https" or parsed.netloc != "ads.google.com"
            or not parsed.path.startswith("/aw/") or len(ocid) != 1
            or not re.fullmatch(r"\d+", ocid[0])):
        raise ValueError("请复制 Google Ads 子账户概览的完整网址，网址需带 ocid=。")


def check(command):
    return subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                          creationflags=subprocess.CREATE_NO_WINDOW).returncode == 0


def node_runtime():
    versions = Path.home() / ".workbuddy" / "binaries" / "node" / "versions"
    candidates = sorted(versions.glob("*/node.exe"), reverse=True)
    if node_path := shutil.which("node"):
        candidates.append(Path(node_path))
    for node in candidates:
        npm = node.parent / "node_modules/npm/bin/npm-cli.js"
        if npm.is_file() and check([node, "-e", "process.exit(parseInt(process.versions.node)<20?1:0)"]):
            return node, npm
    raise ValueError("需要 Node.js 20 或更新版本及 npm。请安装 Node.js LTS 后再打开配置。")


def has_excel(python):
    return python.is_file() and check(
        [python, "-c", "import sys, openpyxl; assert sys.version_info >= (3, 11)"]
    )


def install(command, message, cwd=None):
    result = subprocess.run(command, cwd=cwd, capture_output=True, timeout=180,
                            creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:
        raise RuntimeError(message)


def prepare_dependencies():
    node, npm = node_runtime()
    lock = read_json(SKILL / "package-lock.json")
    version = lock["packages"]["node_modules/playwright-core"]["version"]
    runtime = LOCAL / "runtime" / version
    runtime.mkdir(parents=True, exist_ok=True)
    module = runtime / "node_modules/playwright-core/package.json"
    if not module.is_file() or read_json(module).get("version") != version:
        for name in ("package.json", "package-lock.json"):
            shutil.copyfile(SKILL / name, runtime / name)
        install([node, npm, "ci", "--omit=dev", "--no-audit", "--no-fund"],
                "Playwright 依赖安装失败，请检查网络后再试。", runtime)
        if not module.is_file() or read_json(module).get("version") != version:
            raise RuntimeError("Playwright 依赖安装后未通过版本检查。")
    python = Path(sys.executable)
    if not has_excel(python):
        # 额外的 Excel 依赖仅放在工具自己的环境。
        environment = LOCAL / "python"
        target = environment / "Scripts/python.exe"
        if not target.is_file():
            install([python, "-m", "venv", environment], "无法建立 Excel 所需的 Python 环境。")
        if not has_excel(target):
            install([target, "-m", "pip", "install", "openpyxl"], "Excel 依赖安装失败，请检查网络后再试。")
        if not has_excel(target):
            raise RuntimeError("Excel 环境检查未通过。")
        python = target
    return node, python, runtime


def save_settings(profile, token, customer, url):
    validate_fields(profile, token, customer, url)
    node, python, runtime = prepare_dependencies()
    existing = read_json(SETTINGS) if SETTINGS.is_file() else {}
    same_profile = existing.get("chromeProfile") == profile
    accounts = dict(existing.get("accounts", {})) if same_profile else {}
    accounts[customer] = url
    data = dict(chromeProfile=profile, token=normalize_token(token), accounts=accounts,
                node=str(node), python=str(python), runtime=str(runtime))
    if same_profile and existing.get("downloads"):
        data["downloads"] = existing["downloads"]
    # 依赖就绪后才替换配置，保存失败时保留原配置。
    with NamedTemporaryFile("w", dir=LOCAL, encoding="utf-8", newline="\n", delete=False) as stream:
        temporary = Path(stream.name)
        json.dump(data, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    try:
        temporary.replace(SETTINGS)
    finally:
        temporary.unlink(missing_ok=True)


def show_window(guided=False) -> int:
    profiles = chrome_profiles()
    view = Template((SKILL / "scripts" / "setup.html").read_text(encoding="utf-8"))
    page = "/" + token_urlsafe(32)
    finished = False
    saving = Lock()
    try:
        previous = read_json(SETTINGS) if SETTINGS.is_file() else {}
    except (OSError, ValueError):
        previous = {}
    active = previous.get("chromeProfile")
    selected = active if active in profiles else profiles[0] if len(profiles) == 1 else ""
    options = [('<option value="">请选择</option>' if profiles else
                '<option value="">未检测到 Playwright 扩展</option>')]
    for profile in profiles:
        flag = " selected" if profile == selected else ""
        options.append(f'<option value="{escape(profile)}"{flag}>{escape(profile)}</option>')

    class SetupRequest(BaseHTTPRequestHandler):
        def log_message(self, *_args: object) -> None:
            # 表单含本机凭据，关闭访问日志，也不在响应里回显令牌。
            return

        def reply(self, status: int, html: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            # Chrome 在 no-referrer 下会把表单 POST 的 Origin 设为 null。
            self.send_header("Referrer-Policy", "same-origin")
            self.send_header("Content-Security-Policy",
                             "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(html.encode("utf-8"))

        def form(self, error: str = "", success: bool = False) -> None:
            message = "配置已完成。请回到 WorkBuddy 继续下载。" if success else error
            self.reply(200, view.substitute(
                options="".join(options), message=escape(message), action=page,
                form_state="hidden" if success else "", disabled="" if profiles else "disabled",
                extension_store=EXTENSION_STORE, google_ads=GOOGLE_ADS,
            ))

        def allowed(self) -> bool:
            return self.path == page and self.headers.get("Host") == address

        def do_GET(self) -> None:
            if not self.allowed():
                self.send_error(404)
                return
            self.form()

        def do_POST(self) -> None:
            nonlocal finished
            if not self.allowed() or self.headers.get("Origin") != origin:
                self.send_error(403)
                return
            if not saving.acquire(blocking=False):
                self.form("正在保存，请等待上一次提交完成。")
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 16384:
                    self.send_error(400)
                    return
                data = parse_qs(self.rfile.read(length).decode("utf-8"), max_num_fields=8)
                profile, token, customer, url = (
                    data.get(key, [""])[0].strip() for key in ("profile", "token", "customer", "url")
                )
                if profile not in profiles:
                    raise ValueError("请安装扩展，然后重新打开配置工具。")
                if not token and SETTINGS.is_file():
                    current = read_json(SETTINGS)
                    if profile == current.get("chromeProfile"):
                        token = current.get("token", "")
                save_settings(profile, token, customer, url)
            except subprocess.TimeoutExpired:
                self.form("安装依赖超时，请检查网络后再试。")
            except (OSError, ValueError, RuntimeError) as error:
                self.form(str(error))
            else:
                self.form(success=True)
                finished = True
            finally:
                saving.release()

    with ThreadingHTTPServer(("127.0.0.1", 0), SetupRequest) as server:
        server.timeout = 1
        address = f"127.0.0.1:{server.server_port}"
        origin = "http://" + address
        location = origin + page
        print("本机配置页面：" + location, flush=True)
        webbrowser.open(location)
        if guided:
            try:
                open_chrome(GOOGLE_ADS if profiles else EXTENSION_STORE, selected or None)
            except (OSError, ValueError) as error:
                print(error, file=sys.stderr, flush=True)
        deadline = time.monotonic() + 900
        while not finished and time.monotonic() < deadline:
            server.handle_request()
    if not finished:
        print("配置等待超时。请让 WorkBuddy 重新打开配置页面。", flush=True)
        return 2
    return 0


def run_report(request, workspace):
    if not SETTINGS.is_file():
        raise ValueError("请先让 WorkBuddy 打开 Google Ads 报表的首次配置页面。")
    settings = read_json(SETTINGS)
    node = settings.get("node")
    if not node:
        node, _ = node_runtime()
    return subprocess.call([node, SKILL / "scripts/download.mjs", request, workspace])


if __name__ == "__main__":
    try:
        if len(sys.argv) == 1:
            sys.exit(show_window())
        elif sys.argv[1:] == ["--setup"]:
            sys.exit(show_window(guided=True))
        elif len(sys.argv) >= 2 and sys.argv[1] == "--metrics":
            sys.exit(subprocess.call([sys.executable, "-X", "utf8", SKILL / "scripts/metric_defaults.py",
                                      "workbuddy", *sys.argv[2:]]))
        elif len(sys.argv) in (2, 3) and sys.argv[1] in ("--check", "--login"):
            customer = sys.argv[2] if len(sys.argv) == 3 else None
            if customer and not re.fullmatch(r"\d{3}-\d{3}-\d{4}", customer):
                raise ValueError("客户号的格式应为 123-456-7890。")
            if sys.argv[1] == "--check":
                sys.exit(check_settings(customer))
            open_login(customer)
        elif len(sys.argv) == 4 and sys.argv[1] == "--run":
            sys.exit(run_report(sys.argv[2], sys.argv[3]))
        else:
            raise ValueError("用法：setup.cmd --setup | --check [客户号] | --login [客户号] | --metrics [--add 报表 列名 ...] | --run request.json 工作区")
    except (OSError, TypeError, ValueError, RuntimeError) as error:
        print(error, file=sys.stderr)
        if len(sys.argv) == 1:
            input("按回车关闭窗口。")
        sys.exit(1)
