# Stage 05 — experimental remote input

The local XDK xbdm.dll exports controller automation functions. The Python gateway uses those exports without patching game memory. Enable this only for a console you own on a trusted LAN and choose an unused controller slot.

```powershell
python GATEWAY/server.py --ip 192.168.1.50 --controller 1
```

The browser sends complete controller states (buttons, both triggers, both sticks) at a capped rate. It supports a standard Gamepad API controller, keyboard and basic touch buttons. The server validates ranges and attempts to neutralize input after 250 ms without updates. If the console/network is disconnected, remote neutralization may fail until connectivity returns; do not rely on it as a hardware guarantee. No Guide/system button.

**Not verified on hardware:** availability of automation on the installed RGH XBDM build, binding order and controller coexistence. Do not replace your existing physical controller. If automation is unavailable, omit the controller flag. Host tests use a synthetic backend, not a simulated Xbox result.
