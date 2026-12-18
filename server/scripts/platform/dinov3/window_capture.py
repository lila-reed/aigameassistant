"""只读取选中的 Windows 窗口客户区。阻塞的 PrintWindow 由调用方限时回收。"""
import ctypes as c
from ctypes import wintypes as w
import json
import os
import sys


if os.name == "nt":
    def bind(library, name, result, *args):
        fn = getattr(library, name)
        fn.restype, fn.argtypes = result, args
        return fn

    user, kernel, gdi = c.windll.user32, c.windll.kernel32, c.windll.gdi32
    callback = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    enumerate_windows = bind(user, "EnumWindows", w.BOOL, callback, w.LPARAM)
    visible = bind(user, "IsWindowVisible", w.BOOL, w.HWND)
    minimized = bind(user, "IsIconic", w.BOOL, w.HWND)
    ancestor = bind(user, "GetAncestor", w.HWND, w.HWND, w.UINT)
    title = bind(user, "GetWindowTextW", c.c_int, w.HWND, w.LPWSTR, c.c_int)
    owner = bind(user, "GetWindowThreadProcessId", w.DWORD, w.HWND, c.POINTER(w.DWORD))
    open_process = bind(kernel, "OpenProcess", w.HANDLE, w.DWORD, w.BOOL, w.DWORD)
    query_name = bind(kernel, "QueryFullProcessImageNameW", w.BOOL, w.HANDLE, w.DWORD, w.LPWSTR, c.POINTER(w.DWORD))
    close = bind(kernel, "CloseHandle", w.BOOL, w.HANDLE)
    client_rect = bind(user, "GetClientRect", w.BOOL, w.HWND, c.POINTER(w.RECT))
    get_dc = bind(user, "GetDC", w.HDC, w.HWND)
    release = bind(user, "ReleaseDC", c.c_int, w.HWND, w.HDC)
    print_window = bind(user, "PrintWindow", w.BOOL, w.HWND, w.HDC, w.UINT)
    create_dc = bind(gdi, "CreateCompatibleDC", w.HDC, w.HDC)
    create_bitmap = bind(gdi, "CreateCompatibleBitmap", w.HBITMAP, w.HDC, c.c_int, c.c_int)
    select = bind(gdi, "SelectObject", w.HANDLE, w.HDC, w.HANDLE)
    delete_bitmap = bind(gdi, "DeleteObject", w.BOOL, w.HANDLE)
    delete_dc = bind(gdi, "DeleteDC", w.BOOL, w.HDC)
    read_bitmap = bind(gdi, "GetDIBits", c.c_int, w.HDC, w.HBITMAP, w.UINT, w.UINT, c.c_void_p, c.c_void_p, w.UINT)


def describe(hwnd):
    if not visible(hwnd) or minimized(hwnd) or ancestor(hwnd, 2) != hwnd:
        return None
    name = c.create_unicode_buffer(256)
    pid = w.DWORD()
    if not title(hwnd, name, len(name)) or not name.value.strip() or not owner(hwnd, c.byref(pid)):
        return None
    process = open_process(0x1000, False, pid.value)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not process:
        return None
    try:
        path = c.create_unicode_buffer(32768)
        size = w.DWORD(len(path))
        if query_name(process, 0, path, c.byref(size)):
            return dict(handle=str(hwnd), pid=pid.value, title=name.value.strip(), process=os.path.basename(path.value))
    finally:
        close(process)


def list_windows():
    if os.name != "nt":
        raise ValueError
    result = []

    @callback
    def visit(hwnd, _):
        info = describe(hwnd)
        if info:
            result.append(info)
        return len(result) < 128

    enumerate_windows(visit, 0)
    return result


def capture_window(handle, pid):
    if os.name != "nt" or not handle.isdecimal() or not 0 < int(handle) <= 0xFFFFFFFF:
        raise ValueError
    from PIL import Image
    import struct
    hwnd = int(handle)
    info = describe(hwnd)
    rect = w.RECT()
    if not info or info["pid"] != pid or not client_rect(hwnd, c.byref(rect)):
        raise ValueError
    width, height = rect.right, rect.bottom
    if min(width, height) < 20 or max(width, height) > 8192 or width * height > 16_777_216:
        raise ValueError
    dc = get_dc(hwnd)
    if not dc:
        raise ValueError
    memory = bitmap = old = None
    try:
        memory = create_dc(dc)
        bitmap = memory and create_bitmap(dc, width, height)
        old = bitmap and select(memory, bitmap)
        # PW_CLIENTONLY | PW_RENDERFULLCONTENT。不能用桌面裁切替代，避免采到其他窗口。
        if not old or not print_window(hwnd, memory, 3):
            raise ValueError
        select(memory, old)
        old = None
        # 32 位自顶向下的 BITMAPINFOHEADER，读取前解除位图选择。
        header = c.create_string_buffer(struct.pack("<IiiHHIIiiII", 40, width, -height, 1, 32, 0, 0, 0, 0, 0, 0))
        data = c.create_string_buffer(width * height * 4)
        if read_bitmap(memory, bitmap, 0, height, data, header, 0) != height:
            raise ValueError
        current = describe(hwnd)
        if not current or current["pid"] != pid:
            raise ValueError
        image = Image.frombytes("RGB", (width, height), data.raw, "raw", "BGRX")
        if not image.getbbox():
            raise ValueError
        return image
    finally:
        if old:
            select(memory, old)
        if bitmap:
            delete_bitmap(bitmap)
        if memory:
            delete_dc(memory)
        release(hwnd, dc)


if __name__ == "__main__":
    if os.name != "nt":
        sys.exit(1)
    # 仅调整当前短时取帧进程，防止系统缩放裁掉客户区。
    if hasattr(user, "SetProcessDpiAwarenessContext"):
        user.SetProcessDpiAwarenessContext(c.c_void_p(-4))
    else:
        user.SetProcessDPIAware()
    if len(sys.argv) == 1:
        print(json.dumps(list_windows()))
    else:
        try:
            frame = capture_window(sys.argv[1], int(sys.argv[2]))
            frame.thumbnail((960, 960))
            if min(frame.size) < 20:
                raise ValueError
            frame.save(sys.stdout.buffer, "JPEG", quality=92)
        except (ValueError, OSError):
            sys.exit(1)
