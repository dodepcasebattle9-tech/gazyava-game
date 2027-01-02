//! POSIX backend (Linux/macOS). Mirrors net_win.zig's surface so the serving
//! logic in launcher.zig can be exercised on the machine that builds the EXE.
const std = @import("std");
const builtin = @import("builtin");

pub const enabled = builtin.os.tag != .windows;

pub usingnamespace if (!enabled) struct {} else struct {
    pub const Handle = usize;
    pub const invalid: Handle = @as(Handle, @bitCast(@as(isize, -1)));

    const AF_INET: c_int = 2;
    const SOCK_STREAM: c_int = 1;
    const SOL_SOCKET: c_int = 1;
    const SO_RCVTIMEO: c_int = 20;
    const SO_REUSEADDR: c_int = 2;

    const SockAddrIn = extern struct {
        sin_family: u16,
        sin_port: u16,
        sin_addr: u32,
        sin_zero: [8]u8,
    };

    const TimeVal = extern struct { sec: c_long, usec: c_long };

    const POLLIN: i16 = 0x0001;

    const PollFd = extern struct {
        fd: c_int,
        events: i16,
        revents: i16,
    };

    const c = struct {
        extern fn socket(af: c_int, ty: c_int, pr: c_int) callconv(.C) c_int;
        extern fn bind(s: c_int, a: *const anyopaque, len: u32) callconv(.C) c_int;
        extern fn listen(s: c_int, backlog: c_int) callconv(.C) c_int;
        extern fn accept(s: c_int, addr: ?*anyopaque, len: ?*u32) callconv(.C) c_int;
        extern fn recv(s: c_int, buf: [*]u8, len: usize, flags: c_int) callconv(.C) isize;
        extern fn send(s: c_int, buf: [*]const u8, len: usize, flags: c_int) callconv(.C) isize;
        extern fn close(fd: c_int) callconv(.C) c_int;
        extern fn getsockname(s: c_int, addr: ?*anyopaque, len: ?*u32) callconv(.C) c_int;
        extern fn setsockopt(s: c_int, lvl: c_int, opt: c_int, val: ?*const anyopaque, len: u32) callconv(.C) c_int;
        extern fn poll(fds: [*]PollFd, nfds: u64, ms: c_int) callconv(.C) c_int;
    };

    pub fn initNet() void {}

    pub fn openListeningSocket() ?Handle {
        const s = c.socket(AF_INET, SOCK_STREAM, 0);
        if (s < 0) return null;
        return @intCast(s);
    }

    fn addrFor(port: u16) SockAddrIn {
        return .{
            .sin_family = AF_INET,
            .sin_port = std.mem.bigToNative(u16, port),
            .sin_addr = std.mem.bigToNative(u32, 0x7F000001),
            .sin_zero = [_]u8{0} ** 8,
        };
    }

    pub fn bindListen(h: Handle, port: u16) bool {
        const s: c_int = @intCast(h);
        var opt: c_int = 1;
        _ = c.setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &opt, @sizeOf(c_int));
        var a = addrFor(port);
        if (c.bind(s, &a, @sizeOf(SockAddrIn)) != 0) return false;
        if (c.listen(s, 64) != 0) return false;
        var tv = TimeVal{ .sec = 4, .usec = 0 };
        _ = c.setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, @sizeOf(TimeVal));
        return true;
    }

    pub fn portOf(h: Handle) u16 {
        var a = addrFor(0);
        var len: u32 = @sizeOf(SockAddrIn);
        if (c.getsockname(@intCast(h), &a, &len) != 0) return 0;
        return std.mem.bigToNative(u16, a.sin_port);
    }

    pub fn accept(h: Handle) ?Handle {
        const a = c.accept(@intCast(h), null, null);
        return if (a < 0) null else @intCast(a);
    }

    pub fn waitReadable(h: Handle, ms: u32) bool {
        var pfd = [1]PollFd{.{ .fd = @intCast(h), .events = POLLIN, .revents = 0 }};
        return c.poll(&pfd, 1, @intCast(ms)) > 0;
    }

    pub fn sleepMs(ms: u32) void {
        std.c.usleep(ms * 1000);
    }

    pub fn recvSome(h: Handle, buf: []u8) ?usize {
        const n = c.recv(@intCast(h), buf.ptr, buf.len, 0);
        return if (n <= 0) null else @intCast(n);
    }

    pub fn sendAll(h: Handle, bytes: []const u8) void {
        const s: c_int = @intCast(h);
        var off: usize = 0;
        while (off < bytes.len) {
            const n = c.send(s, bytes.ptr + off, bytes.len - off, 0);
            if (n <= 0) return;
            off += @intCast(n);
        }
    }

    pub fn closeSocket(h: Handle) void {
        _ = c.close(@intCast(h));
    }

    pub fn openUrl(alloc: std.mem.Allocator, url: []const u8) void {
        var child = std.process.Child.init(&[_][]const u8{ "xdg-open", url }, alloc);
        child.stdout_behavior = .Ignore;
        child.stderr_behavior = .Ignore;
        child.spawn() catch {};
    }

    pub fn hasConsole() bool {
        return true;
    }

    pub fn bannerHook() void {}

    pub fn fail(title: []const u8, text: []const u8) void {
        std.debug.print("{s}: {s}\n", .{ title, text });
    }
};
