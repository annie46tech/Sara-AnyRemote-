using System.Text.Json.Serialization;

namespace AnyRemote.Network.Signaling;

public sealed record IceServerDescriptor(
    [property: JsonPropertyName("urls")] string[] Urls,
    [property: JsonPropertyName("username")] string? Username = null,
    [property: JsonPropertyName("credential")] string? Credential = null);

public sealed record SignalingEnvelope
{
    [JsonPropertyName("type")] public required string Type { get; init; }
    [JsonPropertyName("from")] public string? FromDeviceId { get; init; }
    [JsonPropertyName("to")] public string? ToDeviceId { get; init; }
    [JsonPropertyName("sessionId")] public string? SessionId { get; init; }
    [JsonPropertyName("nonce")] public string? Nonce { get; init; }
    [JsonPropertyName("signature")] public string? SignatureBase64Url { get; init; }
    [JsonPropertyName("sealedPayload")] public string? SealedPayloadBase64Url { get; init; }
    [JsonPropertyName("payload")] public string? PlainPayloadJson { get; init; }
    [JsonPropertyName("iceServers")] public IceServerDescriptor[]? IceServers { get; init; }
    [JsonPropertyName("timestamp")] public long TimestampUnix { get; init; }
}

public sealed record SealedSdpPayload(
    [property: JsonPropertyName("sdpType")] string SdpType,
    [property: JsonPropertyName("sdp")] string Sdp,
    [property: JsonPropertyName("dtlsFingerprint")] string DtlsFingerprint,
    [property: JsonPropertyName("preferHevc")] bool PreferHevc = false);

public sealed record SealedIceCandidatePayload(
    [property: JsonPropertyName("candidate")] string Candidate,
    [property: JsonPropertyName("sdpMid")] string? SdpMid,
    [property: JsonPropertyName("sdpMLineIndex")] int SdpMLineIndex);
