using System.Buffers.Binary;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;

namespace AnyRemote.Network.Discovery;

/// <summary>
/// Minimal RFC 6762 mDNS responder advertising this PC's presence on the local Wi-Fi/LAN
/// under <c>_anyremote._tcp.local</c> without opening any unauthenticated remote-control port.
/// </summary>
public sealed class MdnsAdvertiser : IAsyncDisposable
{
    private static readonly IPAddress MdnsMulticastIpv4 = IPAddress.Parse("224.0.0.251");
    private const int MdnsPort = 5353;
    private const string ServiceType = "_anyremote._tcp.local";

    private readonly string _deviceId;
    private readonly string _deviceName;
    private int _lanSignalingPort;
    private UdpClient? _udp;
    private CancellationTokenSource? _cts;
    private Task? _loopTask;

    public MdnsAdvertiser(string deviceId, string deviceName, int lanSignalingPort = 0)
    {
        _deviceId = deviceId;
        _deviceName = deviceName;
        _lanSignalingPort = lanSignalingPort;
    }

    public void SetLanSignalingPort(int port) => _lanSignalingPort = port;

    public void Start()
    {
        if (_cts is not null) return;
        _cts = new CancellationTokenSource();

        try
        {
            _udp = new UdpClient();
            _udp.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
            _udp.Client.Bind(new IPEndPoint(IPAddress.Any, MdnsPort));
            _udp.JoinMulticastGroup(MdnsMulticastIpv4);
            NetworkChange.NetworkAddressChanged += OnNetworkAddressChanged;
            _loopTask = Task.Run(() => ListenAndRespondAsync(_cts.Token));
        }
        catch
        {
            // Non-fatal if another mDNS daemon holds exclusive bind or multicast is unavailable
        }
    }

    private void OnNetworkAddressChanged(object? sender, EventArgs e)
    {
        if (_cts is { IsCancellationRequested: false })
        {
            _ = BroadcastAsync(new IPEndPoint(MdnsMulticastIpv4, MdnsPort));
        }
    }

    public byte[] BuildAnnouncementPacket(IPAddress hostIp)
    {
        string instanceName = $"{_deviceId}.{ServiceType}";
        string hostTarget = $"{_deviceId}.local";
        string txt1 = $"id={_deviceId}";
        string txt2 = $"name={_deviceName}";

        using var ms = new MemoryStream(256);
        // DNS Header: ID=0, Flags=0x8400 (Response, Authoritative), QD=0, AN=4, NS=0, AR=0
        WriteUInt16BE(ms, 0);
        WriteUInt16BE(ms, 0x8400);
        WriteUInt16BE(ms, 0);
        WriteUInt16BE(ms, 4);
        WriteUInt16BE(ms, 0);
        WriteUInt16BE(ms, 0);

        // 1. PTR: _anyremote._tcp.local -> <deviceId>._anyremote._tcp.local
        WriteDnsName(ms, ServiceType);
        WriteUInt16BE(ms, 12); // PTR
        WriteUInt16BE(ms, 1);  // IN
        WriteUInt32BE(ms, 120);
        byte[] instanceWire = EncodeDnsName(instanceName);
        WriteUInt16BE(ms, (ushort)instanceWire.Length);
        ms.Write(instanceWire);

        // 2. SRV: <instance> -> LAN WS signaling port when active (0 in unit tests without open listener), target <deviceId>.local
        WriteDnsName(ms, instanceName);
        WriteUInt16BE(ms, 33); // SRV
        WriteUInt16BE(ms, 0x8001);
        WriteUInt32BE(ms, 120);
        byte[] targetWire = EncodeDnsName(hostTarget);
        WriteUInt16BE(ms, (ushort)(6 + targetWire.Length));
        WriteUInt16BE(ms, 0); // priority
        WriteUInt16BE(ms, 0); // weight
        WriteUInt16BE(ms, (ushort)Math.Clamp(_lanSignalingPort, 0, ushort.MaxValue));
        ms.Write(targetWire);

        // 3. TXT: id=... name=... [ws=...]
        WriteDnsName(ms, instanceName);
        WriteUInt16BE(ms, 16); // TXT
        WriteUInt16BE(ms, 0x8001);
        WriteUInt32BE(ms, 120);
        byte[] t1 = Encoding.UTF8.GetBytes(txt1);
        byte[] t2 = Encoding.UTF8.GetBytes(txt2);
        byte[]? t3 = _lanSignalingPort > 0 ? Encoding.UTF8.GetBytes($"ws={_lanSignalingPort}") : null;
        int txtLen = (1 + Math.Min(255, t1.Length)) + (1 + Math.Min(255, t2.Length)) + (t3 is null ? 0 : 1 + Math.Min(255, t3.Length));
        WriteUInt16BE(ms, (ushort)txtLen);
        ms.WriteByte((byte)Math.Min(255, t1.Length));
        ms.Write(t1, 0, Math.Min(255, t1.Length));
        ms.WriteByte((byte)Math.Min(255, t2.Length));
        ms.Write(t2, 0, Math.Min(255, t2.Length));
        if (t3 is not null)
        {
            ms.WriteByte((byte)Math.Min(255, t3.Length));
            ms.Write(t3, 0, Math.Min(255, t3.Length));
        }

        // 4. A: <deviceId>.local -> hostIp
        WriteDnsName(ms, hostTarget);
        WriteUInt16BE(ms, 1); // A
        WriteUInt16BE(ms, 0x8001);
        WriteUInt32BE(ms, 120);
        byte[] ipBytes = hostIp.GetAddressBytes();
        WriteUInt16BE(ms, (ushort)ipBytes.Length);
        ms.Write(ipBytes);

        return ms.ToArray();
    }

    private async Task ListenAndRespondAsync(CancellationToken ct)
    {
        if (_udp is null) return;
        var mcastEndpoint = new IPEndPoint(MdnsMulticastIpv4, MdnsPort);

        // Send initial announcement
        await BroadcastAsync(mcastEndpoint).ConfigureAwait(false);

        while (!ct.IsCancellationRequested)
        {
            try
            {
                var recvTask = _udp.ReceiveAsync(ct).AsTask();
                var completed = await Task.WhenAny(recvTask, Task.Delay(30_000, ct)).ConfigureAwait(false);
                if (completed == recvTask)
                {
                    var res = await recvTask.ConfigureAwait(false);
                    if (ContainsServiceQuery(res.Buffer))
                        await BroadcastAsync(mcastEndpoint).ConfigureAwait(false);
                }
                else
                {
                    await BroadcastAsync(mcastEndpoint).ConfigureAwait(false);
                }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch
            {
                try { await Task.Delay(2_000, ct).ConfigureAwait(false); }
                catch { break; }
            }
        }
    }

    private async Task BroadcastAsync(IPEndPoint endpoint)
    {
        if (_udp is null) return;
        IPAddress? localIp = GetPrimaryLanIpv4();
        if (localIp is null) return;
        byte[] pkt = BuildAnnouncementPacket(localIp);
        await _udp.SendAsync(pkt, pkt.Length, endpoint).ConfigureAwait(false);
    }

    private static bool ContainsServiceQuery(byte[] packet)
    {
        if (packet.Length < 12) return false;
        ushort flags = BinaryPrimitives.ReadUInt16BigEndian(packet.AsSpan(2, 2));
        if ((flags & 0x8000) != 0) return false; // ignore responses
        string ascii = Encoding.ASCII.GetString(packet);
        return ascii.Contains("_anyremote", StringComparison.OrdinalIgnoreCase);
    }

    public static IPAddress? GetPrimaryLanIpv4()
    {
        return GetLocalIpv4Addresses().FirstOrDefault();
    }

    /// <summary>
    /// Returns active non-loopback IPv4 addresses across physical and virtual interfaces,
    /// prioritizing physical adapters with default gateways ahead of secondary/virtual links.
    /// </summary>
    public static IReadOnlyList<IPAddress> GetLocalIpv4Addresses()
    {
        var preferred = new List<IPAddress>();
        var secondary = new List<IPAddress>();
        foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (nic.OperationalStatus != OperationalStatus.Up ||
                nic.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel)
                continue;

            string desc = $"{nic.Name} {nic.Description}";
            bool isVirtual =
                desc.Contains("vEthernet", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("Hyper-V", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("WSL", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("VirtualBox", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("VMware", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("Tailscale", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("ZeroTier", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("Wintun", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("WireGuard", StringComparison.OrdinalIgnoreCase) ||
                desc.Contains("TAP-", StringComparison.OrdinalIgnoreCase);

            var props = nic.GetIPProperties();
            bool hasGateway = props.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork);

            foreach (var addr in props.UnicastAddresses)
            {
                if (addr.Address.AddressFamily != AddressFamily.InterNetwork || IPAddress.IsLoopback(addr.Address))
                    continue;

                if (!isVirtual && hasGateway)
                    preferred.Add(addr.Address);
                else
                    secondary.Add(addr.Address);
            }
        }
        preferred.AddRange(secondary);
        return preferred;
    }

    private static byte[] EncodeDnsName(string name)
    {
        using var ms = new MemoryStream(name.Length + 2);
        WriteDnsName(ms, name);
        return ms.ToArray();
    }

    private static void WriteDnsName(Stream s, string name)
    {
        foreach (string label in name.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            byte[] bytes = Encoding.UTF8.GetBytes(label);
            s.WriteByte((byte)Math.Min(63, bytes.Length));
            s.Write(bytes, 0, Math.Min(63, bytes.Length));
        }
        s.WriteByte(0);
    }

    private static void WriteUInt16BE(Stream s, ushort val)
    {
        Span<byte> buf = stackalloc byte[2];
        BinaryPrimitives.WriteUInt16BigEndian(buf, val);
        s.Write(buf);
    }

    private static void WriteUInt32BE(Stream s, uint val)
    {
        Span<byte> buf = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(buf, val);
        s.Write(buf);
    }

    public async ValueTask DisposeAsync()
    {
        NetworkChange.NetworkAddressChanged -= OnNetworkAddressChanged;
        if (_cts is not null)
        {
            _cts.Cancel();
            _udp?.Dispose();
            if (_loopTask is not null)
            {
                try { await _loopTask.ConfigureAwait(false); } catch { }
            }
            _cts.Dispose();
            _cts = null;
        }
    }
}
