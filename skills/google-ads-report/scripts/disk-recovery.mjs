import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const archiveScript = fileURLToPath(new URL('./archive_reports.py',import.meta.url));

export function createDiskRecovery({python = 'python',downloads}) {
  if (typeof downloads !== 'string' || !downloads.trim()) {
    throw new Error('需要已核实的 Chrome 下载目录');
  }
  return (manifest,signal) => new Promise((resolve,reject) => {
    const report = manifest.reports[0];
    const process = execFile(python,[
      '-X','utf8',archiveScript,'-','--recover',report.id,
      '--downloads',downloads,'--watch-download','45',
    ],{encoding:'utf8',signal,windowsHide:true,timeout:50000},(error,stdout) => {
      if (error) {
        reject(error);
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (parseError) {
        reject(parseError);
      }
    });
    // 浏览器先返回时会取消子进程，stdin 可能随之关闭。
    process.stdin.on('error',reject);
    process.stdin.end(JSON.stringify(manifest),'utf8');
  });
}
