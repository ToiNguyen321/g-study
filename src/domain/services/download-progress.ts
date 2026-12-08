/** Only measured transfer units may drive a determinate indicator. */
export type DownloadProgress = {
  completed: number;
  total: number;
  unit: 'bytes' | 'units';
};
