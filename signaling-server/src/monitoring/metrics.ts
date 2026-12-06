export class ServerMetrics {
  public httpRequestsTotal = 0;
  public authFailuresTotal = 0;
  public rateLimitRejectionsTotal = 0;
  public wsConnectionsTotal = 0;
  public wsDisconnectsTotal = 0;
  public wsHeartbeatTimeoutsTotal = 0;
  public sessionsCreatedTotal = 0;
  public sessionsRejectedTotal = 0;
  public turnCredentialsMintedTotal = 0;

  snapshot(onlineDevices: number, activeSessions: number) {
    return {
      uptimeSeconds: Math.floor(process.uptime()),
      onlineDevices,
      activeSessions,
      httpRequestsTotal: this.httpRequestsTotal,
      authFailuresTotal: this.authFailuresTotal,
      rateLimitRejectionsTotal: this.rateLimitRejectionsTotal,
      wsConnectionsTotal: this.wsConnectionsTotal,
      wsDisconnectsTotal: this.wsDisconnectsTotal,
      wsHeartbeatTimeoutsTotal: this.wsHeartbeatTimeoutsTotal,
      sessionsCreatedTotal: this.sessionsCreatedTotal,
      sessionsRejectedTotal: this.sessionsRejectedTotal,
      turnCredentialsMintedTotal: this.turnCredentialsMintedTotal,
    };
  }
}
