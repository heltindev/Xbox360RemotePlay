"""Host-only tests with explicitly synthetic frame and controller backends."""
import ctypes
import io
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from PIL import Image

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"GATEWAY"))
from capture import private_target
from controller import Controller, Gamepad, parse_state
from server import Latest, Server

NEUTRAL = dict(buttons=0,lt=0,rt=0,lx=0,ly=0,rx=0,ry=0)
class FakeXdk:
    def __init__(self): self.states=[];self.disconnected=False
    def bind(self,*a): return 0
    def connect(self,*a): return 0
    def set(self,slot,p):
        self.states.append(ctypes.cast(p,ctypes.POINTER(Gamepad)).contents.buttons);return 0
    def disconnect(self,*a): self.disconnected=True;return 0
    def unbind(self,*a): return 0

class SyntheticCapture:
    def frame(self,*a):
        b=io.BytesIO()
        Image.new("RGB",(320,180),"green").save(b,"JPEG")
        return b.getvalue(),(320,180),1

class Tests(unittest.TestCase):
    def test_address(self):
        self.assertEqual(private_target("192.168.0.10"),"192.168.0.10")
        for ip in ("8.8.8.8","127.0.0.1","example.com"):
            with self.assertRaises(ValueError): private_target(ip)
    def test_input_validation(self):
        self.assertEqual(ctypes.sizeof(Gamepad),12)
        self.assertEqual(parse_state(dict(NEUTRAL,buttons=4096)).buttons,4096)
        for data in (dict(NEUTRAL,lt=256),dict(NEUTRAL,buttons=1024),dict(NEUTRAL,lx=True),{}):
            with self.assertRaises(ValueError): parse_state(data)
    def test_watchdog(self):
        backend=FakeXdk()
        c=Controller("192.168.0.10",0,backend)
        try:
            c.update(dict(NEUTRAL,buttons=4096))
            self.assertEqual(backend.states[-1],4096)
            deadline=time.monotonic()+2
            while backend.states[-1]!=0 and time.monotonic()<deadline:time.sleep(.025)
            self.assertEqual(backend.states[-1],0)
        finally: c.close()
        self.assertTrue(backend.disconnected)
    def test_http(self):
        latest=Latest(SyntheticCapture(),fps=10)
        worker=threading.Thread(target=latest.run,daemon=True);worker.start()
        srv=Server(("127.0.0.1",0),latest,"test-token")
        t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
        base=f"http://127.0.0.1:{srv.server_port}"
        def get(path,auth=True):
            return urlopen(Request(base+path,headers={"Authorization":"Bearer test-token"} if auth else {}),timeout=2)
        try:
            with self.assertRaises(HTTPError) as e: get("/api/status",False)
            self.assertEqual(e.exception.code,401)
            with get("/",False) as r:self.assertIn(b"Xbox360",r.read())
            deadline=time.monotonic()+2
            while not latest.status()["connected"] and time.monotonic()<deadline:time.sleep(.02)
            with get("/api/status") as r:self.assertTrue(json.load(r)["connected"])
            with get("/api/frame") as r:
                self.assertEqual(r.headers["Content-Type"],"image/jpeg")
                with Image.open(io.BytesIO(r.read())) as im:self.assertEqual(im.size,(320,180))
            with self.assertRaises(HTTPError) as e:get("/not-a-route")
            self.assertEqual(e.exception.code,404)
        finally:
            latest.stop.set();srv.shutdown();srv.server_close();worker.join(2);t.join(2)

if __name__=="__main__":unittest.main()
