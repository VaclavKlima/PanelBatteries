# SPDX-License-Identifier: GPL-3.0-or-later
"""Read the requested devices once. Without arguments, probe all supported devices."""

import fcntl
import json
import os
from pathlib import Path
import select
import signal
import struct
import sys
import time


POWER = Path("/sys/class/power_supply")
HID = Path("/sys/class/hidraw")
NOVA = Path("/sys/bus/hid/devices")
NOVA_ID = (3, 0x1038, 0x2232)  # BUS_USB, vendor, wireless receiver
HIDIOCGRAWINFO = 0x80084803  # _IOR('H', 0x03, struct hidraw_devinfo) on Linux x86_64


def reading(percent, charging):
    if not 0 <= percent <= 100:
        raise ValueError("Invalid percentage")
    return {"percent": percent, "state": "charging" if charging else "online"}


def mouse():
    # HID++ numbering can change after suspend, USB hotplug or wired charging.
    result = {"state": "offline"}
    for supply in POWER.glob("hidpp_battery_*"):
        try:
            fields = dict(line.split("=", 1) for line in
                          (supply / "uevent").read_text().splitlines() if "=" in line)
            model = fields.get("POWER_SUPPLY_MODEL_NAME", "").upper()
            if not (model == "G502" or model.startswith("G502 LIGHTSPEED")):
                continue
            if fields.get("POWER_SUPPLY_ONLINE") == "0":
                continue
            status = fields.get("POWER_SUPPLY_STATUS")
            if status == "Unknown":
                continue
            result = reading(int(fields["POWER_SUPPLY_CAPACITY"]), status == "Charging")
            if result["state"] == "charging":
                break
        except (OSError, KeyError, ValueError):
            continue
    return result


def parse_nova(data):
    # Nova 5 status report, as documented by Sapd/HeadsetControl:
    # lib/devices/steelseries_arctis_nova_5.hpp (getBattery).
    if len(data) < 16 or data[0] != 0xB0:
        raise ValueError("Missing Nova 5 status")
    if data[1] == 2:
        return {"state": "offline"}
    return reading(data[3], data[4] == 1)


def query_receiver(node):
    fd = os.open(node, os.O_RDWR | os.O_NONBLOCK | os.O_NOFOLLOW)
    try:
        # Check the open descriptor and interface before sending the only
        # request. Never send a status query to a reused hidraw number.
        info = struct.unpack("IHH", fcntl.ioctl(fd, HIDIOCGRAWINFO, bytes(8)))
        interface = HID / node.name / "device" / ".." / "bInterfaceNumber"
        if info != NOVA_ID or interface.read_text().strip() != "03":
            raise ValueError("Unexpected device")
        if os.write(fd, bytes([0, 0xB0])) != 2:
            raise OSError("Incomplete status query")
        deadline = time.monotonic() + 1.2
        while (remaining := deadline - time.monotonic()) > 0:
            if not select.select([fd], [], [], remaining)[0]:
                break
            data = os.read(fd, 128)
            if not data:
                break
            if data[0] == 0xB0:
                return parse_nova(data)
        return {"state": "unavailable"}
    finally:
        os.close(fd)


def headset():
    for dev in NOVA.glob("0003:1038:2232.*"):
        try:
            if (dev / ".." / "bInterfaceNumber").read_text().strip() != "03":
                continue
            for entry in (dev / "hidraw").glob("hidraw*"):
                return query_receiver(Path("/dev") / entry.name)
        except PermissionError:
            return {"state": "denied"}
        except (OSError, ValueError):
            return {"state": "unavailable"}
    return {"state": "unplugged"}


READERS = {"mouse": mouse, "headset": headset}


def read_devices(keys):
    requested = set(keys)
    return {key: reader() for key, reader in READERS.items() if key in requested}


if __name__ == "__main__":
    signal.alarm(5)
    print(json.dumps(read_devices(sys.argv[1:] or READERS)))
