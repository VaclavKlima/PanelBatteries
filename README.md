# Panel Batteries

[Česky](README.cs.md) · [Download for GNOME 51](https://github.com/VaclavKlima/PanelBatteries/releases/latest/download/panel-batteries.shell-extension.zip) · [Add a device](docs/adding-a-device.md)

See the battery levels of a **Logitech G502 LIGHTSPEED** and a **SteelSeries Arctis Nova 5** in the GNOME top bar. Click either percentage for charging status, low-battery alerts and device selection.

![GNOME panel showing a G502 at 53% and a charging Arctis Nova 5 at 45%](docs/panel.png)

## Choose what you see

Open **Zobrazená zařízení** (Visible devices) and switch off any device you don't use. Your selection persists across logins. Hidden devices disappear from the top bar and battery list, receive no battery queries and produce no alerts. Hide both and a small battery icon remains so you can turn them back on.

![Device switches with only the mouse enabled](docs/mouse-only.png)

The interface is in Czech. The extension refreshes every 30 seconds and when you open the menu. A green bolt means charging. A dash means no reading is available.

**Upozornit při 20 %** enables one notification per device when a reading reaches 20% or less on battery. Charging or reaching 25% resets the alert. The percentage turns red at 10%.

## Install

Tested on Bazzite with GNOME Shell 51.2, Wayland and Linux x86-64. The reader uses the Python standard library at `/usr/bin/python3`. It runs as your user, with no background service or network requests.

1. Download [panel-batteries.shell-extension.zip](https://github.com/VaclavKlima/PanelBatteries/releases/latest/download/panel-batteries.shell-extension.zip). In the download directory run

   ```sh
   gnome-extensions install ./panel-batteries.shell-extension.zip
   ```

2. Sign out of the GNOME desktop and sign back in to load the new extension. Then enable it in Extensions or run

   ```sh
   gnome-extensions enable panel-batteries@kolega
   ```

3. Open **Zobrazená zařízení** and choose your devices. For a mouse-only setup, turn off the headset and skip the USB step below.

To update an existing installation, use `gnome-extensions install --force ./panel-batteries.shell-extension.zip` and start a new desktop session.

### Arctis Nova 5 receiver access

The mouse uses the kernel's HID++ battery data. The headset needs its wireless USB receiver (`1038:2232`, interface `03`). A charging cable alone won't provide this reading.

If the menu says **Chybí přístup k USB přijímači**, review the [included udev rule](69-kolega-arctis-nova5.rules). It grants the active local user read and write access to this receiver's control interface. The reader sends only a status query. On a system using systemd and udev, install the rule once and reconnect the receiver.

```sh
ext="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/panel-batteries@kolega"
sudo install -m 0644 "$ext/69-kolega-arctis-nova5.rules" /etc/udev/rules.d/
sudo udevadm control --reload
```

### Troubleshooting and removal

- **Odpojeno** means the device is offline. For the headset, check that it is powered on and connected to its USB receiver.
- **USB přijímač není připojen** means the supported receiver was not found. Check the ID with `lsusb -d 1038:2232`.
- Check extension state with `gnome-extensions info panel-batteries@kolega`. To inspect one reading, run `/usr/bin/python3 -IS "$ext/battery.py" mouse` or replace `mouse` with `headset`. Set `ext` as shown above first.
- Remove the extension with `gnome-extensions uninstall panel-batteries@kolega`. If you installed the optional rule and no longer need it, remove only `/etc/udev/rules.d/69-kolega-arctis-nova5.rules`, reload the rules and reconnect the receiver.

## Build and contribute

From a checkout, run `make check` for the offline tests or `make bundle` to test and create `dist/panel-batteries.shell-extension.zip`. Building requires GNU Make, Python 3.11+, GJS, `glib-compile-schemas` and `gnome-extensions`.

The [keyboard walkthrough](docs/adding-a-device.md) shows how to add a reader, register a panel row and test it with simulated hardware. For device requests, share the model, connection type and available battery fields. Leave out serial numbers and Bluetooth addresses.

## Credits and license

The [HeadsetControl Nova 5 implementation](https://github.com/Sapd/HeadsetControl/blob/7690dc46f2053c22ce40993fdeeeb22b9806855d/lib/devices/steelseries_arctis_nova_5.hpp) was the reference for interpreting the headset status report. Panel Batteries runs independently of HeadsetControl. Screenshots show the extension running in GNOME Shell with sample readings.

Released under the [GNU General Public License, version 3 or later](LICENSE) (`GPL-3.0-or-later`).
