use crate::models::{NetworkDiagnostics, ServerPlayerSample, ServerStatus};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

/// Real Minecraft Server List Ping (SLP protocol 1.7+) over TCP.
pub async fn ping_minecraft_server(address: &str, port: u16) -> ServerStatus {
    let target = format!("{address}:{port}");
    let start = Instant::now();

    let stream_res = tokio::time::timeout(
        Duration::from_secs(4),
        TcpStream::connect(&target),
    )
    .await;

    let mut stream = match stream_res {
        Ok(Ok(s)) => s,
        Ok(Err(e)) => return offline_status(address, port, format!("Connection failed: {e}")),
        Err(_) => return offline_status(address, port, "Timed out connecting to server.".into()),
    };

    let ping_ms = start.elapsed().as_millis() as u64;

    // Build Handshake Packet (id 0x00, protocol 763 for 1.20.1, next state 1 = status)
    let mut handshake = Vec::new();
    write_varint(&mut handshake, 0x00);
    write_varint(&mut handshake, 763);
    write_mc_string(&mut handshake, address);
    handshake.extend_from_slice(&port.to_be_bytes());
    write_varint(&mut handshake, 1);

    let mut packet = Vec::new();
    write_varint(&mut packet, handshake.len() as i32);
    packet.extend_from_slice(&handshake);
    // Status Request Packet (length 1, id 0x00)
    packet.push(0x01);
    packet.push(0x00);

    if stream.write_all(&packet).await.is_err() {
        return offline_status(address, port, "Failed sending status handshake.".into());
    }

    let read_res = tokio::time::timeout(Duration::from_secs(4), async {
        let _packet_len = read_varint(&mut stream).await?;
        let packet_id = read_varint(&mut stream).await?;
        if packet_id != 0x00 {
            return Err("Unexpected SLP packet ID".to_string());
        }
        let json_len = read_varint(&mut stream).await? as usize;
        if json_len > 2 * 1024 * 1024 {
            return Err("Server response too large".to_string());
        }
        let mut buf = vec![0u8; json_len];
        stream
            .read_exact(&mut buf)
            .await
            .map_err(|e| e.to_string())?;
        String::from_utf8(buf).map_err(|e| e.to_string())
    })
    .await;

    let json_text = match read_res {
        Ok(Ok(s)) => s,
        Ok(Err(e)) => return offline_status(address, port, e),
        Err(_) => return offline_status(address, port, "Server status response timed out.".into()),
    };

    let Ok(val) = serde_json::from_str::<serde_json::Value>(&json_text) else {
        return offline_status(address, port, "Invalid server status JSON.".into());
    };

    let players_online = val
        .pointer("/players/online")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as u32;
    let players_max = val
        .pointer("/players/max")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as u32;
    let player_sample = val
        .pointer("/players/sample")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| {
                    Some(ServerPlayerSample {
                        name: item.get("name")?.as_str()?.to_string(),
                        id: item.get("id").and_then(|s| s.as_str()).unwrap_or("").to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let version_name = val
        .pointer("/version/name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let motd = extract_motd(val.get("description"));

    ServerStatus {
        online: true,
        address: address.to_string(),
        port,
        ping_ms,
        players_online,
        players_max,
        player_sample,
        motd,
        version_name,
        error: None,
    }
}

/// Multi-probe TCP latency, packet loss, and port reachability diagnostics.
pub async fn run_network_diagnostics(host: &str, port: u16) -> NetworkDiagnostics {
    let target = format!("{host}:{port}");
    let probes = 5usize;
    let mut samples_ms = Vec::with_capacity(probes);
    let mut successes = Vec::new();

    for _ in 0..probes {
        let start = Instant::now();
        let res = tokio::time::timeout(
            Duration::from_millis(2500),
            TcpStream::connect(&target),
        )
        .await;
        match res {
            Ok(Ok(_stream)) => {
                let ms = start.elapsed().as_millis() as u64;
                samples_ms.push(Some(ms));
                successes.push(ms);
            }
            _ => {
                samples_ms.push(None);
            }
        }
        tokio::time::sleep(Duration::from_millis(120)).await;
    }

    let loss = ((probes - successes.len()) as f64 / probes as f64) * 100.0;
    let tcp_reachable = !successes.is_empty();
    let (avg, min, max) = if tcp_reachable {
        let sum: u64 = successes.iter().sum();
        let min_v = *successes.iter().min().unwrap_or(&0) as f64;
        let max_v = *successes.iter().max().unwrap_or(&0) as f64;
        (sum as f64 / successes.len() as f64, min_v, max_v)
    } else {
        (0.0, 0.0, 0.0)
    };

    let diagnosis = if !tcp_reachable {
        format!("Port {port} on {host} could not be reached. The server may be offline, restarting, or blocked by a firewall.")
    } else if loss >= 40.0 {
        format!("High packet loss ({loss:.0}%) detected. Lag is likely caused by unstable Wi-Fi or ISP routing.")
    } else if avg > 150.0 {
        format!("Server is reachable, but latency is elevated ({avg:.0} ms avg).")
    } else {
        format!("Healthy connection to {host}:{port} ({avg:.0} ms avg, {loss:.0}% loss).")
    };

    NetworkDiagnostics {
        host: host.to_string(),
        port,
        tcp_reachable,
        avg_latency_ms: avg,
        min_latency_ms: min,
        max_latency_ms: max,
        packet_loss_percent: loss,
        samples_ms,
        diagnosis,
    }
}

fn offline_status(address: &str, port: u16, err: String) -> ServerStatus {
    ServerStatus {
        online: false,
        address: address.to_string(),
        port,
        ping_ms: 0,
        players_online: 0,
        players_max: 0,
        player_sample: Vec::new(),
        motd: String::new(),
        version_name: String::new(),
        error: Some(err),
    }
}

fn extract_motd(desc: Option<&serde_json::Value>) -> String {
    let Some(val) = desc else {
        return String::new();
    };
    if let Some(s) = val.as_str() {
        return strip_mc_colors(s);
    }
    let mut out = val
        .get("text")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if let Some(extra) = val.get("extra").and_then(|v| v.as_array()) {
        for part in extra {
            if let Some(t) = part.get("text").and_then(|v| v.as_str()) {
                out.push_str(t);
            }
        }
    }
    strip_mc_colors(&out)
}

fn strip_mc_colors(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '§' {
            let _ = chars.next();
            continue;
        }
        out.push(c);
    }
    out.trim().to_string()
}

fn write_varint(buf: &mut Vec<u8>, mut val: i32) {
    loop {
        let mut temp = (val & 0b0111_1111) as u8;
        val = ((val as u32) >> 7) as i32;
        if val != 0 {
            temp |= 0b1000_0000;
        }
        buf.push(temp);
        if val == 0 {
            break;
        }
    }
}

fn write_mc_string(buf: &mut Vec<u8>, s: &str) {
    write_varint(buf, s.len() as i32);
    buf.extend_from_slice(s.as_bytes());
}

async fn read_varint(stream: &mut TcpStream) -> Result<i32, String> {
    let mut num_read = 0u32;
    let mut result = 0i32;
    loop {
        let mut byte = [0u8; 1];
        stream
            .read_exact(&mut byte)
            .await
            .map_err(|e| e.to_string())?;
        let read = byte[0];
        let val = (read & 0b0111_1111) as i32;
        result |= val << (7 * num_read);
        num_read += 1;
        if num_read > 5 {
            return Err("VarInt too big".into());
        }
        if (read & 0b1000_0000) == 0 {
            break;
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_section_color_codes() {
        assert_eq!(strip_mc_colors("§6§lFatGoats §bTCG"), "FatGoats TCG");
    }
}
