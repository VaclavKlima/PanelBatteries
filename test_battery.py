"""Offline tests. Run with /usr/bin/python3 -B -m unittest test_battery."""

import os
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

from extension import battery


class SelectionTests(unittest.TestCase):
    def test_only_selected_devices_are_queried(self):
        with patch.dict(battery.READERS, clear=True, mouse=lambda: battery.reading(53, False),
                        headset=lambda: self.fail("Touched a hidden USB receiver")):
            self.assertEqual(battery.read_devices(["mouse", "mouse", "unknown"]),
                             {"mouse": {"state": "online", "percent": 53}})
            self.assertEqual(battery.read_devices([]), {})
            self.assertEqual(battery.read_devices(["unknown"]), {})

    def test_headset_only(self):
        with patch.dict(battery.READERS, clear=True, headset=lambda: battery.reading(45, True),
                        mouse=lambda: self.fail("Polled a hidden mouse")):
            self.assertEqual(battery.read_devices(["headset"]),
                             {"headset": {"state": "charging", "percent": 45}})


class MouseTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(battery, "POWER", root))

    def supply(self, number, name, percent, status="Discharging", online=1):
        path = battery.POWER / f"hidpp_battery_{number}"
        path.mkdir()
        (path / "uevent").write_text(
            f"POWER_SUPPLY_MODEL_NAME={name}\nPOWER_SUPPLY_CAPACITY={percent}\n"
            f"POWER_SUPPLY_STATUS={status}\nPOWER_SUPPLY_ONLINE={online}\n")

    def test_hotplug_and_wired_charging(self):
        self.supply(0, "Other mouse", 90, "Charging")
        self.supply(7, "G502 LIGHTSPEED Wireless Gaming Mouse", 53)
        self.assertEqual(battery.mouse(), {"state": "online", "percent": 53})
        self.supply(8, "G502", 56, "Charging")
        self.assertEqual(battery.mouse(), {"state": "charging", "percent": 56})

    def test_ignore_disconnected_and_invalid_supplies(self):
        self.supply(1, "G502", 66, online=0)
        self.supply(2, "G502", 55, "Unknown")
        self.supply(3, "G502", "bad")
        self.supply(4, "G502", 101)
        self.assertEqual(battery.mouse(), {"state": "offline"})


class HeadsetTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(battery, "NOVA", root / "devices"))
        self.enterContext(patch.object(battery, "HID", root / "hidraw"))
        battery.NOVA.mkdir()
        self.interface = root / "usb" / "bInterfaceNumber"
        dev = root / "usb" / "device"
        (dev / "hidraw").mkdir(parents=True)
        (dev / "hidraw" / "hidraw7").touch()
        (battery.HID / "hidraw7").mkdir(parents=True)
        (battery.HID / "hidraw7" / "device").symlink_to(dev)
        self.receiver = battery.NOVA / "0003:1038:2232.00A1"
        self.receiver.symlink_to(dev)
        self.interface.write_text("03\n")

        # Replace I/O inside the reader only. No live /dev nodes are opened.
        self.io = self.enterContext(patch.object(
            battery, "os", O_RDWR=os.O_RDWR, O_NONBLOCK=os.O_NONBLOCK, O_NOFOLLOW=os.O_NOFOLLOW))
        self.io.open.return_value = 42
        self.io.write.return_value = 2
        self.info = self.enterContext(patch.object(battery.fcntl, "ioctl"))
        self.info.return_value = struct.pack("IHH", 3, 0x1038, 0x2232)
        self.ready = self.enterContext(patch.object(battery.select, "select"))
        self.ready.return_value = ([42], [], [])

    def test_charging_after_unrelated_report(self):
        self.io.read.side_effect = [b"\x20", bytes.fromhex("b0 03 02 10 01 00") + bytes(58)]
        self.assertEqual(battery.headset(), {"state": "charging", "percent": 16})
        self.io.write.assert_called_once_with(42, b"\x00\xb0")
        self.io.close.assert_called_once_with(42)

    def test_online_and_disconnected(self):
        for level in (0, 53, 100):
            report = bytes([0xB0, 3, 2, level, 0]) + bytes(59)
            self.assertEqual(battery.parse_nova(report), {"state": "online", "percent": level})
        report = bytes([0xB0, 2, 2, 80, 1]) + bytes(59)
        self.assertEqual(battery.parse_nova(report), {"state": "offline"})

    def test_invalid_reports_and_timeout(self):
        for report in (b"\xb0", bytes(64), b"\xb0\x03\x02\xff" + bytes(60)):
            with self.subTest(report=report), self.assertRaises(ValueError):
                battery.parse_nova(report)
        self.ready.return_value = ([], [], [])
        self.assertEqual(battery.headset(), {"state": "unavailable"})
        self.io.read.assert_not_called()
        self.io.close.assert_called_once_with(42)

    def test_reused_device_number_and_wrong_interface_never_get_a_query(self):
        self.info.return_value = struct.pack("IHH", 3, 0x1038, 0x2230)
        self.assertEqual(battery.headset(), {"state": "unavailable"})
        self.io.close.assert_called_once_with(42)
        self.interface.write_text("04\n")
        self.assertEqual(battery.headset(), {"state": "unplugged"})
        self.io.open.assert_called_once()
        self.io.write.assert_not_called()

    def test_permission_denied_and_unplugged(self):
        self.io.open.side_effect = PermissionError()
        self.assertEqual(battery.headset(), {"state": "denied"})
        self.receiver.unlink()
        self.assertEqual(battery.headset(), {"state": "unplugged"})
        self.io.write.assert_not_called()
