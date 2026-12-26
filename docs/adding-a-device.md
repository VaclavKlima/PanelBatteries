# Add a wireless keyboard

This optional example adds a third device to your local build. Use the same key in the Python reader and the GNOME panel so users can show or hide the keyboard independently.

## Read the battery

Look in `/sys/class/power_supply/*/uevent` for the keyboard’s `POWER_SUPPLY_MODEL_NAME`, `POWER_SUPPLY_CAPACITY` and `POWER_SUPPLY_STATUS`. Use the exact model name in place of `Example Keyboard`. The directory name can change on reconnect. This example assumes a single keyboard of that model and requires no USB permissions.

Add this function above `READERS` in [battery.py](../extension/battery.py). It uses the existing `POWER` path and `reading()` helper.

```python
def keyboard():
    for path in POWER.glob("*/uevent"):
        try:
            lines = path.read_text().splitlines()
        except OSError:
            continue
        fields = dict(line.split("=", 1) for line in lines if "=" in line)
        if fields.get("POWER_SUPPLY_MODEL_NAME") != "Example Keyboard":
            continue
        if "0" in (fields.get("POWER_SUPPLY_PRESENT"), fields.get("POWER_SUPPLY_ONLINE")):
            continue
        status = fields.get("POWER_SUPPLY_STATUS")
        if status not in ("Charging", "Discharging", "Full", "Not charging"):
            return {"state": "unavailable"}
        try:
            return reading(int(fields["POWER_SUPPLY_CAPACITY"]), status == "Charging")
        except (KeyError, ValueError):
            return {"state": "unavailable"}
    return {"state": "offline"}
```

Register the function in `READERS`. Pass the function itself so `read_devices(keys)` can skip the keyboard when hidden.

```python
READERS = {"mouse": mouse, "headset": headset, "keyboard": keyboard}
```

## Show it in the panel

Append the following entry inside `DEVICES` in [extension.js](../extension/extension.js). Choose a stable, unique key. Alerts and the `hidden-devices` preference use this key, so no new GSettings schema entry is needed.

```js
    {key: 'keyboard', name: 'Example Keyboard', icon: 'input-keyboard-symbolic'},
```

[status.js](../extension/status.js) expects an integer `percent` from 0 to 100 for `online` and `charging`. Omit `percent` for `offline` (disconnected), `unavailable` (no valid reading), `unplugged` (receiver absent) and `denied` (receiver access blocked). The panel shows a dash for these states. Zero is a real reading that can trigger a low-battery alert.

## Test without hardware

Add this method to `MouseTests` in [test_battery.py](../test_battery.py) to reuse its temporary power supplies. Keep the example model name in sync with the reader.

```python
    def test_keyboard(self):
        self.supply(0, "Other model", 99)
        self.supply(1, "Example Keyboard", 76, online=0)
        self.assertEqual(battery.keyboard(), {"state": "offline"})
        self.supply(2, "Example Keyboard", 34, "Charging")
        self.assertEqual(battery.read_devices(["keyboard"]),
                         {"keyboard": {"state": "charging", "percent": 34}})
```

Run both suites from the repository root.

```sh
/usr/bin/python3 -B -m unittest -q test_battery
gjs -m test_status.js
```

Reinstall the updated extension and sign in again. Check the charging icon and menu, then hide the keyboard and verify that the other two readings remain visible.

## Devices that require USB queries

Check for a kernel battery reading first. If a receiver needs a vendor command, document the protocol and use only its battery status query. The Nova 5 command is specific to that receiver. Verify the open device’s bus, vendor ID, product ID and interface before writing. Scope any udev access to the matching control interface and active local user. Bound the wait, validate report type and length, and close the descriptor on every path. Follow `HeadsetTests` to prove that a mismatched device receives no writes.
