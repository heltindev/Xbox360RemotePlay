"""Opt-in XDK automation controller, experimental on RGH/JTAG."""
import ctypes as c
import os
from pathlib import Path
import struct
import threading
import time
from capture import private_target

class Gamepad(c.Structure):
    _fields_ = [("buttons",c.c_uint16),("lt",c.c_uint8),("rt",c.c_uint8),
                ("lx",c.c_int16),("ly",c.c_int16),("rx",c.c_int16),("ry",c.c_int16)]

def parse_state(data):
    ranges = {"buttons":(0,65535),"lt":(0,255),"rt":(0,255),
              "lx":(-32768,32767),"ly":(-32768,32767),
              "rx":(-32768,32767),"ry":(-32768,32767)}
    if not isinstance(data,dict) or set(data)!=set(ranges):
        raise ValueError("Unexpected fields")
    for k,(lo,hi) in ranges.items():
        if type(data[k]) is not int or not lo<=data[k]<=hi:
            raise ValueError("Out of range")
    if data["buttons"] & 0x0c00:
        raise ValueError("System buttons are not supported")
    return Gamepad(**data)

def check(hr):
    if hr < 0:
        raise RuntimeError(f"XDK automation error 0x{hr & 0xffffffff:08x}")

class Xdk:
    def __init__(self, ip):
        folder = Path(os.environ["XEDK"]) / "bin" / ("x64" if struct.calcsize("P")==8 else "win32")
        self.directory = os.add_dll_directory(str(folder))
        self.dll = c.WinDLL(str(folder/"xbdm.dll"))
        self.target = self.function("DmSetXboxNameNoRegister",[c.c_char_p])
        self.bind = self.function("DmAutomationBindController",[c.c_uint32,c.c_uint32])
        self.connect = self.function("DmAutomationConnectController",[c.c_uint32])
        self.set = self.function("DmAutomationSetGamepadState",[c.c_uint32,c.POINTER(Gamepad)])
        self.disconnect = self.function("DmAutomationDisconnectController",[c.c_uint32])
        self.unbind = self.function("DmAutomationUnbindController",[c.c_uint32])
        check(self.target(private_target(ip).encode("ascii")))
    def function(self,name,args):
        f=getattr(self.dll,name); f.argtypes=args; f.restype=c.c_int32; return f

class Controller:
    def __init__(self,ip,slot,backend=None):
        if type(slot) is not int or not 0<=slot<=3: raise ValueError("Invalid slot")
        self.xdk=backend if backend is not None else Xdk(ip)
        self.slot=slot
        self.lock=threading.Lock()
        self.stopped=threading.Event()
        self.last=0
        self.active=False
        self.closed=False
        self.bound=False
        check(self.xdk.bind(slot, 32))
        self.bound=True
        try:
            check(self.xdk.connect(slot))
            check(self.xdk.set(slot,c.byref(Gamepad())))
        except Exception:
            try: self.xdk.disconnect(slot)
            finally: self.xdk.unbind(slot)
            raise
        self.worker=threading.Thread(target=self.watchdog,daemon=True)
        self.worker.start()
    def update(self,data):
        pad=parse_state(data)
        with self.lock:
            if self.closed: raise RuntimeError("Controller closed")
            # Mark active before the call so the watchdog attempts release even on failure.
            self.active=True; self.last=time.monotonic()
            check(self.xdk.set(self.slot,c.byref(pad)))
    def watchdog(self):
        while not self.stopped.wait(.05):
            with self.lock:
                if self.active and time.monotonic()-self.last>.25:
                    try:
                        check(self.xdk.set(self.slot,c.byref(Gamepad())))
                        self.active=False
                    except Exception:
                        pass
    def close(self):
        self.stopped.set()
        self.worker.join(timeout=1)
        with self.lock:
            if self.closed:return
            self.closed=True
            try: self.xdk.set(self.slot,c.byref(Gamepad()))
            finally:
                try: self.xdk.disconnect(self.slot)
                finally: self.xdk.unbind(self.slot)
