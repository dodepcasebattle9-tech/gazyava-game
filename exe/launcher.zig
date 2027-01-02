//! NO SIGNAL: 03.17 — standalone launcher.
//!
//! The whole game (index.html, style.css, js/, vendor/three.module.js) is baked
//! into this executable as exe/game.pak. At runtime it opens a loopback socket,
//! serves the bundle from memory, and pops the game in a chromeless browser
//! window. No installer, no dependencies, nothing written to disk.
//!
//! Build: see exe/build-exe.sh

const std = @import("std");
const builtin = @import("builtin");

const net = if (builtin.os.tag == .windows) @import("net_win.zig") else @import("net_posix.zig");

const PAK = @embedFile("game.pak");
const VERSION = "03.17";
const PORT_FIRST = 8735;
const PORT_LAST = 8745;

const Entry = struct {
    path: []const u8,
    data: []const u8,
};

/// Walk the embedded container and return the entry with this exact path.
fn lookup(path: []const u8) ?Entry {
    const b = PAK;
    if (b.len < 8 or !std.mem.eql(u8, b[0..4], "NSPK")) return null;
    const count = std.mem.readInt(u32, b[4..8], .little);
    var i: usize = 8;
    var n: u32 = 0;
    while (n < count) : (n += 1) {
        if (i + 2 > b.len) return null;
        const plen = std.mem.readInt(u16, b[i..][0..2], .little);
        i += 2;
        if (i + @as(usize, plen) + 4 > b.len) return null;
        const p = b[i..][0..plen];
        i += plen;
        const dlen = std.mem.readInt(u32, b[i..][0..4], .little);
        i += 4;
        if (i + @as(usize, dlen) > b.len) return null;
        const d = b[i..][0..dlen];
        i += dlen;
        if (std.mem.eql(u8, p, path)) return .{ .path = p, .data = d };
    }
    return null;
}

fn countEntries() usize {
    const b = PAK;
    if (b.len < 8 or !std.mem.eql(u8, b[0..4], "NSPK")) return 0;
    const count = std.mem.readInt(u32, b[4..8], .little);
    var i: usize = 8;
    var n: u32 = 0;
    while (n < count) : (n += 1) {
        if (i + 2 > b.len) break;
        const plen = std.mem.readInt(u16, b[i..][0..2], .little);
        i += 2 + @as(usize, plen) + 4;
        if (i > b.len) break;
        const dlen = std.mem.readInt(u32, b[i - 4 ..][0..4], .little);
        i += @as(usize, dlen);
        if (i > b.len) break;
    }
    return n;
}

fn mimeFor(path: []const u8) []const u8 {
    const ext = std.fs.path.extension(path);
    if (std.mem.eql(u8, ext, ".html")) return "text/html; charset=utf-8";
    if (std.mem.eql(u8, ext, ".css")) return "text/css; charset=utf-8";
    if (std.mem.eql(u8, ext, ".js") or std.mem.eql(u8, ext, ".mjs")) return "text/javascript; charset=utf-8";
    if (std.mem.eql(u8, ext, ".json")) return "application/json; charset=utf-8";
    if (std.mem.eql(u8, ext, ".md") or std.mem.eql(u8, ext, ".txt")) return "text/plain; charset=utf-8";
    if (std.mem.eql(u8, ext, ".svg")) return "image/svg+xml";
    if (std.mem.eql(u8, ext, ".png")) return "image/png";
    if (std.mem.eql(u8, ext, ".jpg") or std.mem.eql(u8, ext, ".jpeg")) return "image/jpeg";
    if (std.mem.eql(u8, ext, ".ico")) return "image/x-icon";
    if (std.mem.eql(u8, ext, ".woff2")) return "font/woff2";
    if (std.mem.eql(u8, ext, ".mp3")) return "audio/mpeg";
    if (std.mem.eql(u8, ext, ".ogg")) return "audio/ogg";
    if (std.mem.eql(u8, ext, ".wav")) return "audio/wav";
    return "application/octet-stream";
}

fn percentHex(c: u8) ?u8 {
    return switch (c) {
        '0'...'9' => c - '0',
        'a'...'f' => c - 'a' + 10,
        'A'...'F' => c - 'A' + 10,
        else => null,
    };
}

fn decodeTarget(raw: []const u8, out: []u8) ?[]const u8 {
    var o: usize = 0;
    var i: usize = 0;
    while (i < raw.len) : (i += 1) {
        var c = raw[i];
        if (c == '%' and i + 2 < raw.len) {
            const hi = percentHex(raw[i + 1]) orelse return null;
            const lo = percentHex(raw[i + 2]) orelse return null;
            c = (hi << 4) | lo;
            i += 2;
        }
        if (o >= out.len) return null;
        out[o] = c;
        o += 1;
    }
    return out[0..o];
}

/// Returns false when the request was malformed enough that we should not even
/// try to answer it.
fn normalise(line: []const u8, scratch: []u8) ?[]const u8 {
    var it = std.mem.tokenizeAny(u8, line, " ");
    const method = it.next() orelse return null;
    if (!std.mem.eql(u8, method, "GET") and !std.mem.eql(u8, method, "HEAD")) return null;
    const target = it.next() orelse return null;
    const cut = std.mem.indexOfAny(u8, target, "?#") orelse target.len;
    const raw = decodeTarget(target[0..cut], scratch) orelse return null;
    if (raw.len == 0 or raw[0] != '/') return null;
    if (std.mem.indexOf(u8, raw, "..") != null) return null;
    // Collapse "//" so a sloppy or percent-encoded path still resolves.
    var o: usize = 0;
    for (raw, 0..) |ch, i| {
        if (ch == '/' and i > 0 and raw[i - 1] == '/' and o > 0) continue;
        scratch[o] = ch;
        o += 1;
    }
    return scratch[0..o];
}

fn header(buf: []u8, code: u16, status: []const u8, mime: []const u8, len: usize) []const u8 {
    return std.fmt.bufPrint(buf, "HTTP/1.1 {d} {s}\r\n" ++
        "Content-Type: {s}\r\n" ++
        "Content-Length: {d}\r\n" ++
        "Cache-Control: no-store\r\n" ++
        "X-No-Signal: {s}\r\n" ++
        "Connection: close\r\n\r\n", .{ code, status, mime, len, VERSION }) catch return "";
}

const not_found_text = "NO SIGNAL 03.17 - 404\n\nKadrov s takym putyom net v zapisy.\n(нет такого файла в записи)\n";

var quit_now = false;

fn serve(client: net.Handle, scratch: []u8, hdr: []u8, body_scratch: []u8) void {
    // Collect the request line; browsers always send it in one packet, but be
    // patient with split writes.
    var got: usize = 0;
    var req: usize = 0;
    while (req < 3 and got < scratch.len) : (req += 1) {
        const n = net.recvSome(client, scratch[got..]) orelse break;
        got += n;
        if (std.mem.indexOfScalar(u8, scratch[0..got], '\n') != null) break;
    }
    if (got == 0) return;

    const line = std.mem.trimRight(u8, scratch[0..got], "\r\n");
    const first_end = std.mem.indexOfScalar(u8, line, '\n') orelse line.len;
    const request_line = std.mem.trimRight(u8, line[0..first_end], "\r");

    const is_head = std.mem.startsWith(u8, request_line, "HEAD");
    var path = normalise(request_line, body_scratch) orelse {
        const h = header(hdr, 400, "Bad Request", "text/plain; charset=utf-8", 0);
        net.sendAll(client, h);
        return;
    };

    // "/" and bare directories resolve to the game's entry page.
    if (std.mem.eql(u8, path, "/")) path = "/index.html";
    if (path[path.len - 1] == '/') {
        if (path.len + 10 >= body_scratch.len) return;
        body_scratch[path.len..][0..10].* = "index.html".*;
        path = body_scratch[0 .. path.len + 10];
    }

    // Heartbeat: proves the game tab is still open, and lets the page ask the
    // launcher to shut down (sendBeacon on unload). Same-origin only.
    if (std.mem.eql(u8, path, "/__beat")) {
        const body = "ok\n";
        const h = header(hdr, 200, "OK", "text/plain; charset=utf-8", body.len);
        net.sendAll(client, h);
        net.sendAll(client, body);
        return;
    }
    if (std.mem.eql(u8, path, "/__beat/bye")) {
        const body = "bye\n";
        const h = header(hdr, 200, "OK", "text/plain; charset=utf-8", body.len);
        net.sendAll(client, h);
        net.sendAll(client, body);
        quit_now = true;
        return;
    }

    if (std.mem.eql(u8, path, "/__quit")) {
        const h = header(hdr, 200, "OK", "text/plain; charset=utf-8", not_found_text.len);
        net.sendAll(client, h);
        net.sendAll(client, "stop\n");
        quit_now = true;
        return;
    }

    const e = lookup(path) orelse {
        const body = not_found_text;
        const h = header(hdr, 404, "Not Found", "text/plain; charset=utf-8", body.len);
        net.sendAll(client, h);
        net.sendAll(client, body);
        return;
    };

    const h = header(hdr, 200, "OK", mimeFor(path), e.data.len);
    net.sendAll(client, h);
    if (!is_head) net.sendAll(client, e.data);
}

fn print(w: anytype, comptime f: []const u8, args: anytype) void {
    w.print(f, args) catch {};
}

pub fn main() void {
    const alloc = std.heap.page_allocator;
    const argv = std.process.argsAlloc(alloc) catch return;
    defer alloc.free(argv);
    var ai: usize = 1;

    var want_port: u16 = 0;
    var no_browser = false;
    var max_requests: usize = 0;
    // A windowed build has no console to close, so it retires once the game
    // tab stops beating. The console build lives until you close its window.
    var idle_exit_s: u32 = if (net.hasConsole()) 0 else 60;
    while (ai < argv.len) : (ai += 1) {
        const a = argv[ai];
        if (std.mem.startsWith(u8, a, "--port=")) {
            want_port = std.fmt.parseInt(u16, a["--port=".len..], 10) catch 0;
        } else if (std.mem.eql(u8, a, "--no-browser")) {
            no_browser = true;
        } else if (std.mem.startsWith(u8, a, "--idle-exit=")) {
            idle_exit_s = std.fmt.parseInt(u32, a["--idle-exit=".len..], 10) catch idle_exit_s;
        } else if (std.mem.startsWith(u8, a, "--max-requests=")) {
            max_requests = std.fmt.parseInt(usize, a["--max-requests=".len..], 10) catch 0;
        } else if (std.mem.eql(u8, a, "--version")) {
            print(std.io.getStdOut().writer(), "NO SIGNAL {s}\n", .{VERSION});
            return;
        }
    }

    if (countEntries() == 0) {
        net.fail("NO SIGNAL " ++ VERSION, "Пакет игры повреждён. Внутри нет файлов — перекачайте архив.");
        return;
    }

    net.initNet();
    net.bannerHook();

    const srv = net.openListeningSocket() orelse {
        net.fail("NO SIGNAL " ++ VERSION, "Не удалось открыть сетевой порт.");
        return;
    };

    var port: u16 = 0;
    if (want_port != 0) {
        if (net.bindListen(srv, want_port)) port = want_port;
    } else {
        var p: u16 = PORT_FIRST;
        while (p <= PORT_LAST) : (p += 1) {
            if (net.bindListen(srv, p)) {
                port = p;
                break;
            }
        }
        if (port == 0 and net.bindListen(srv, 0)) port = net.portOf(srv);
    }
    if (port == 0) {
        net.fail("NO SIGNAL " ++ VERSION, "Порты заняты. Закройте прошлый запуск игры и попробуй снова.");
        return;
    }

    var url_buf: [64]u8 = undefined;
    const url = std.fmt.bufPrint(&url_buf, "http://127.0.0.1:{d}/", .{port}) catch return;

    const out = std.io.getStdOut().writer();
    print(out, "\n", .{});
    print(out, "  N O   S I G N A L   :   {s}\n", .{VERSION});
    print(out, "  ------------------------------------------------------\n", .{});
    print(out, "  Игровой сервер: {s}\n", .{url});
    print(out, "  Вшито файлов : {d}\n", .{countEntries()});
    print(out, "  Платформа    : {s}\n", .{@tagName(builtin.os.tag)});
    print(out, "  ------------------------------------------------------\n", .{});
    print(out, "  Если браузер не открылся — скопируйте адрес выше.\n", .{});
    print(out, "  Это окно можно свернуть. Закройте его, чтобы остановить игру.\n\n", .{});

    if (!no_browser) net.openUrl(alloc, url);

    var scratch: [16384]u8 = undefined;
    var hdr: [512]u8 = undefined;
    var body_scratch: [1024]u8 = undefined;
    var served: usize = 0;

    var last_beat: i64 = std.time.milliTimestamp();
    while (!quit_now) {
        if (!net.waitReadable(srv, 1000)) {
            if (idle_exit_s != 0 and served > 0) {
                if (std.time.milliTimestamp() - last_beat > @as(i64, idle_exit_s) * 1000) break;
            }
            continue;
        }
        const c = net.accept(srv) orelse continue;
        serve(c, &scratch, &hdr, &body_scratch);
        net.closeSocket(c);
        served += 1;
        last_beat = std.time.milliTimestamp();
        if (max_requests != 0 and served >= max_requests) break;
    }
}
