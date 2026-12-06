export interface DbRuntimeSnapshot {
  databaseOk: boolean;
  totalUsers: number;
  registeredDevices: number;
  onlineDevices: number;
  activeSessions: number;
}

export class ServerMetrics {
  public httpRequestsTotal = 0;
  public authFailuresTotal = 0;
  public inviteRejectionsTotal = 0;
  public pairingFailuresTotal = 0;
  public webrtcFailuresTotal = 0;
  public rateLimitRejectionsTotal = 0;
  public wsConnectionsTotal = 0;
  public wsDisconnectsTotal = 0;
  public wsHeartbeatTimeoutsTotal = 0;
  public sessionsCreatedTotal = 0;
  public sessionsRejectedTotal = 0;
  public turnCredentialsMintedTotal = 0;

  snapshot(onlineDevices: number, activeSessions: number, dbStats?: Partial<DbRuntimeSnapshot>) {
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    return {
      uptimeSeconds: Math.floor(process.uptime()),
      databaseOk: dbStats?.databaseOk ?? true,
      totalUsers: dbStats?.totalUsers ?? 0,
      registeredDevices: dbStats?.registeredDevices ?? 0,
      onlineDevices,
      activeSessions,
      httpRequestsTotal: this.httpRequestsTotal,
      authFailuresTotal: this.authFailuresTotal,
      inviteRejectionsTotal: this.inviteRejectionsTotal,
      pairingFailuresTotal: this.pairingFailuresTotal,
      webrtcFailuresTotal: this.webrtcFailuresTotal,
      rateLimitRejectionsTotal: this.rateLimitRejectionsTotal,
      wsConnectionsTotal: this.wsConnectionsTotal,
      wsDisconnectsTotal: this.wsDisconnectsTotal,
      wsHeartbeatTimeoutsTotal: this.wsHeartbeatTimeoutsTotal,
      sessionsCreatedTotal: this.sessionsCreatedTotal,
      sessionsRejectedTotal: this.sessionsRejectedTotal,
      turnCredentialsMintedTotal: this.turnCredentialsMintedTotal,
      processMemoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
      processHeapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
      processCpuUserMs: Math.round(cpu.user / 1000),
      processCpuSystemMs: Math.round(cpu.system / 1000),
    };
  }
}
