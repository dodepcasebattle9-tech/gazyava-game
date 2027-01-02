//! Windows backend: Winsock2 + browser launching, resolved straight from the
//! system DLLs, so the resulting PE needs no CRT and ships no extra files.
const std = @import("std");
const builtin = @import("builtin");

pub const enabled = builtin.os.tag == .windows;

pub usingnamespace if (!enabled) struct {} else struct {
    const win = @This();

    pub const Handle = usize;
    pub const invalid: Handle = ~@as(usize, 0);

    const AF_INET: c_int = 2;
    const SOCK_STREAM: c_int = 1;
    const SOL_SOCKET: c_int = 0xffff;
    const SO_RCVTIMEO: c_int = 0x1006;
    const SO_REUSEADDR: c_int = 0x0004;
    const SW_SHOWNORMAL: c_int = 1;

    const POLLIN: i16 = 0x0001;

    const PollFd = extern struct {
        fd: Handle,
        events: i16,
        revents: i16,
    };

    const SockAddrIn = extern struct {
        sin_family: u16,
        sin_port: u16,
        sin_addr: u32,
        sin_zero: [8]u8,
    };

    const c = struct {
        extern "ws2_32" fn WSAStartup(req: u16, data: ?*anyopaque) callconv(.C) c_int;
        extern "ws2_32" fn socket(af: c_int, ty: c_int, pr: c_int) callconv(.C) Handle;
        extern "ws2_32" fn bind(s: Handle, a: *const anyopaque, len: c_int) callconv(.C) c_int;
        extern "ws2_32" fn listen(s: Handle, backlog: c_int) callconv(.C) c_int;
        extern "ws2_32" fn accept(s: Handle, addr: ?*anyopaque, len: ?*c_int) callconv(.C) Handle;
        extern "ws2_32" fn recv(s: Handle, buf: [*]u8, len: c_int, flags: c_int) callconv(.C) c_int;
        extern "ws2_32" fn send(s: Handle, buf: [*]const u8, len: c_int, flags: c_int) callconv(.C) c_int;
        extern "ws2_32" fn closesocket(s: Handle) callconv(.C) c_int;
        extern "ws2_32" fn getsockname(s: Handle, addr: ?*anyopaque, len: ?*c_int) callconv(.C) c_int;
        extern "ws2_32" fn setsockopt(s: Handle, lvl: c_int, opt: c_int, val: ?*const anyopaque, len: c_int) callconv(.C) c_int;
        extern "ws2_32" fn WSAPoll(fds: [*]PollFd, count: u32, ms: c_int) callconv(.C) c_int;

        extern "kernel32" fn SetConsoleOutputCP(cp: u32) callconv(.C) c_int;
        extern "kernel32" fn GetEnvironmentVariableW(name: [*:0]const u16, buf: ?[*]u16, size: u32) callconv(.C) u32;
        extern "kernel32" fn Sleep(ms: u32) callconv(.C) void;
        extern "kernel32" fn GetConsoleWindow() callconv(.C) ?*anyopaque;

        extern "shell32" fn ShellExecuteW(hwnd: ?*anyopaque, op: [*:0]const u16, file: [*:0]const u16, params: ?[*:0]const u16, dir: ?[*:0]const u16, show: c_int) callconv(.C) isize;
        extern "user32" fn MessageBoxW(hwnd: ?*anyopaque, text: [*:0]const u16, caption: [*:0]const u16, kind: u32) callconv(.C) c_int;
    };

    // ---------------------------------------------------------------- sockets
    pub fn initNet() void {
        var data: [512]u8 = undefined;
        _ = c.WSAStartup(0x0202, &data);
    }

    pub fn openListeningSocket() ?Handle {
        const s = c.socket(AF_INET, SOCK_STREAM, 0);
        return if (s == invalid) null else s;
    }

    fn addrFor(port: u16) SockAddrIn {
        return .{
            .sin_family = AF_INET,
            .sin_port = std.mem.bigToNative(u16, port),
            // Loopback only — nothing outside this machine can reach the game.
            .sin_addr = std.mem.bigToNative(u32, 0x7F000001),
            .sin_zero = [_]u8{0} ** 8,
        };
    }

    pub fn bindListen(s: Handle, port: u16) bool {
        var opt: c_int = 1;
        _ = c.setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &opt, @sizeOf(c_int));
        var a = addrFor(port);
        if (c.bind(s, &a, @sizeOf(SockAddrIn)) != 0) return false;
        if (c.listen(s, 64) != 0) return false;
        var tv: u32 = 4000; // ms
        _ = c.setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, @sizeOf(u32));
        return true;
    }

    pub fn portOf(s: Handle) u16 {
        var a = addrFor(0);
        var len: c_int = @sizeOf(SockAddrIn);
        if (c.getsockname(s, &a, &len) != 0) return 0;
        return std.mem.bigToNative(u16, a.sin_port);
    }

    pub fn accept(s: Handle) ?Handle {
        const a = c.accept(s, null, null);
        return if (a == invalid) null else a;
    }

    /// True when the listening socket has a pending connection within ms.
    pub fn waitReadable(s: Handle, ms: u32) bool {
        var pfd = [1]PollFd{.{ .fd = s, .events = POLLIN, .revents = 0 }};
        return c.WSAPoll(&pfd, 1, @intCast(ms)) > 0;
    }

    pub fn sleepMs(ms: u32) void {
        c.Sleep(ms);
    }

    pub fn recvSome(s: Handle, buf: []u8) ?usize {
        const n = c.recv(s, buf.ptr, @intCast(buf.len), 0);
        return if (n <= 0) null else @intCast(n);
    }

    pub fn sendAll(s: Handle, bytes: []const u8) void {
        var off: usize = 0;
        while (off < bytes.len) {
            const n = c.send(s, bytes.ptr + off, @intCast(bytes.len - off), 0);
            if (n <= 0) return;
            off += @intCast(n);
        }
    }

    pub fn closeSocket(s: Handle) void {
        _ = c.closesocket(s);
    }

    // ------------------------------------------------------------------- misc
    fn utf8ToW(alloc: std.mem.Allocator, text: []const u8) ![:0]u16 {
        return std.unicode.utf8ToUtf16LeAllocZ(alloc, text);
    }

    fn envUtf8(name: [*:0]const u16, buf: []u8) ?[]const u8 {
        var wide: [512]u16 = undefined;
        const n = c.GetEnvironmentVariableW(name, &wide, @intCast(wide.len));
        if (n == 0 or n > wide.len) return null;
        const len = std.unicode.utf16LeToUtf8(buf, wide[0..n]) catch return null;
        return buf[0..len];
    }

    /// Profile root: LOCALAPPDATA keeps browser saves (the game's localStorage
    /// checkpoints) across reboots; TEMP would be wiped by Disk Cleanup.
    fn profileRoot(buf: []u8) ?[]const u8 {
        if (envUtf8(std.unicode.utf8ToUtf16LeStringLiteral("LOCALAPPDATA"), buf)) |t| return t;
        if (envUtf8(std.unicode.utf8ToUtf16LeStringLiteral("TEMP"), buf)) |t| return t;
        if (envUtf8(std.unicode.utf8ToUtf16LeStringLiteral("TMP"), buf)) |t| return t;
        return null;
    }

    /// Chromium in --app mode gives a chromeless window, so the game reads as a
    /// standalone app instead of "a website tab". A private user-data-dir keeps
    /// it in its own process instead of gluing a tab onto an open browser.
    fn launchWithArgs(exe: []const u8, profile: []const u8, url: []const u8, title: []const u8) bool {
        const a = std.heap.page_allocator;
        const argv = [_][]const u8{
            exe,
            std.fmt.allocPrint(a, "--app={s}", .{url}) catch return false,
            std.fmt.allocPrint(a, "--user-data-dir={s}", .{profile}) catch return false,
            "--window-size=1280,820",
            "--window-position=80,60",
            "--no-first-run",
            "--no-default-browser-check",
            std.fmt.allocPrint(a, "--default-title={s}", .{title}) catch return false,
        };
        var child = std.process.Child.init(&argv, a);
        child.stdout_behavior = .Ignore;
        child.stderr_behavior = .Ignore;
        child.spawn() catch return false;
        return true;
    }

    pub fn openUrl(alloc: std.mem.Allocator, url: []const u8) void {
        var tmp_buf: [512]u8 = undefined;
        const base = profileRoot(&tmp_buf) orelse "C:\\Windows\\Temp";
        const profile = std.fmt.allocPrint(alloc, "{s}\\NO-SIGNAL-0317", .{base}) catch return;

        const candidates = [_][]const u8{
            "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
            "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        };
        for (candidates) |exe| {
            std.fs.cwd().access(exe, .{}) catch continue;
            if (launchWithArgs(exe, profile, url, "NO SIGNAL: 03:17")) return;
        }
        // Fallback: whatever the user's default browser is, plain tab.
        const op = win.utf8ToW(alloc, "open") catch return;
        defer alloc.free(op);
        const u = win.utf8ToW(alloc, url) catch return;
        defer alloc.free(u);
        _ = c.ShellExecuteW(null, op.ptr, u.ptr, null, null, SW_SHOWNORMAL);
    }

    pub fn hasConsole() bool {
        return c.GetConsoleWindow() != null;
    }

    pub fn bannerHook() void {
        _ = c.SetConsoleOutputCP(65001);
    }

    fn msgbox(title: []const u8, text: []const u8, kind: u32) void {
        const a = std.heap.page_allocator;
        const t = win.utf8ToW(a, title) catch return;
        defer a.free(t);
        const x = win.utf8ToW(a, text) catch return;
        defer a.free(x);
        _ = c.MessageBoxW(null, x.ptr, t.ptr, kind);
    }

    pub fn fail(title: []const u8, text: []const u8) void {
        msgbox(title, text, 0x10); // MB_ICONERROR
        c.Sleep(3000);
    }
};
