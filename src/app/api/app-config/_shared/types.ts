/** 应用配置里的本机目录，Client 与 Server 共用。高德 Key 存在浏览器，不在这里。 */

export type AppLocalConfig = {
  chatStoreDir: string;
  chatSyncRemoteDir: string;
};

export type SaveAppLocalConfigResult = AppLocalConfig & {
  /** 当前进程已经用过旧会话目录，新目录要重启后才生效 */
  restartRequired: boolean;
};
