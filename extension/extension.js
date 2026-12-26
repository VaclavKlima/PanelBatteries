// SPDX-License-Identifier: GPL-3.0-or-later
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {BarLevel} from 'resource:///org/gnome/shell/ui/barLevel.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {describe, shouldNotify} from './status.js';

const DEVICES = [
    {key: 'mouse', name: 'Logitech G502', icon: 'input-mouse-symbolic'},
    {key: 'headset', name: 'SteelSeries Arctis Nova 5', icon: 'audio-headset-symbolic'},
];
const CENTER = Clutter.ActorAlign.CENTER;
const ALERTS = 'low-battery-alerts';
const HIDDEN = 'hidden-devices';

class DeviceRow {
    constructor(device, box, menu, boltIcon) {
        this.device = device;
        this.panel = new St.BoxLayout({y_align: CENTER});
        this.percent = new St.Label({y_align: CENTER});
        this.bolt = new St.Icon({gicon: boltIcon, style_class: 'kolega-bolt', y_align: CENTER});
        this.panel.add_child(new St.Icon({
            icon_name: device.icon, style_class: 'kolega-panel-icon', y_align: CENTER,
        }));
        this.panel.add_child(this.percent);
        this.panel.add_child(this.bolt);
        box.add_child(this.panel);

        const row = new PopupMenu.PopupBaseMenuItem({
            activate: false, hover: false, can_focus: false, style_class: 'kolega-row',
        });
        this.menuItem = row;
        row.add_child(new St.Icon({
            icon_name: device.icon, style_class: 'kolega-device-icon', y_align: CENTER,
        }));
        const details = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL, x_expand: true,
            style_class: 'kolega-details',
        });
        const heading = new St.BoxLayout({style_class: 'kolega-heading'});
        this.value = new St.Label();
        heading.add_child(new St.Label({text: device.name, x_expand: true}));
        heading.add_child(this.value);
        this.level = new BarLevel({accessible_name: device.name});
        this.caption = new St.Label({style_class: 'kolega-caption', opacity: 185});
        details.add_child(heading);
        details.add_child(this.level);
        details.add_child(this.caption);
        row.add_child(details);
        menu.addMenuItem(row);
        this.render(describe({state: 'loading'}));
    }

    render(info) {
        this.panel.style_class = `kolega-device ${info.tone}`;
        this.percent.text = info.text;
        this.bolt.visible = info.tone === 'charging';
        this.value.text = info.text;
        this.caption.text = info.caption;
        this.level.style_class = `barlevel kolega-level ${info.tone}`;
        this.level.value = info.level;
    }
}

export default class PanelBatteries extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._button = new PanelMenu.Button(0.5, 'Baterie myši a sluchátek');
        const box = new St.BoxLayout({style_class: 'kolega-devices'});
        this._button.add_child(box);
        const menu = this._button.menu;
        const bolt = new Gio.FileIcon({file: this.dir.get_child('charging-symbolic.svg')});
        this._rows = DEVICES.map(device => new DeviceRow(device, box, menu, bolt));
        this._emptyIcon = new St.Icon({
            icon_name: 'battery-symbolic', icon_size: 16, y_align: CENTER,
        });
        box.add_child(this._emptyIcon);
        this._separator = new PopupMenu.PopupSeparatorMenuItem();
        menu.addMenuItem(this._separator);
        this._alerts = new PopupMenu.PopupSwitchMenuItem(
            'Upozornit při 20 %', this._settings.get_boolean(ALERTS));
        this._alerts.connect('toggled', (_item, enabled) => this._settings.set_boolean(ALERTS, enabled));
        menu.addMenuItem(this._alerts);

        const devices = new PopupMenu.PopupSubMenuMenuItem('Zobrazená zařízení', false);
        for (const row of this._rows) {
            const {key, name} = row.device;
            row.toggle = new PopupMenu.PopupSwitchMenuItem(name, true);
            row.toggle.connect('toggled', (_item, visible) => {
                const hidden = new Set(this._settings.get_strv(HIDDEN));
                if (visible === !hidden.has(key))
                    return;
                if (visible)
                    hidden.delete(key);
                else
                    hidden.add(key);
                this._settings.set_strv(HIDDEN, [...hidden]);
            });
            devices.menu.addMenuItem(row.toggle);
        }
        menu.addMenuItem(devices);
        this._settings.connectObject(`changed::${HIDDEN}`, () => this._syncDevices(), this._button);
        menu.connect('open-state-changed', (_menu, open) => {
            if (open)
                this._refresh();
        });

        Main.panel.addToStatusArea(this.uuid, this._button, 0, 'right');
        this._syncDevices();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _syncDevices() {
        // A reply from the previous selection must not trigger an alert.
        this._reader?.force_exit();
        this._reader = null;
        const hidden = new Set(this._settings.get_strv(HIDDEN));
        this._visibleRows = this._rows.filter(row => {
            const visible = !hidden.has(row.device.key);
            if (visible && !row.panel.visible)
                row.render(describe({state: 'loading'}));
            row.panel.visible = visible;
            row.menuItem.visible = visible;
            row.toggle.state = visible;
            return visible;
        });
        const empty = this._visibleRows.length === 0;
        this._emptyIcon.visible = empty;
        this._separator.visible = !empty;
        this._alerts.visible = !empty;
        this._button.accessible_name = empty ? 'Vybrat zařízení'
            : this._visibleRows.map(row => row.device.name).join(', ');
        this._refresh();
    }

    _refresh() {
        if (this._reader || !this._button || !this._visibleRows.length)
            return;

        // All device I/O runs outside the compositor with a bounded lifetime.
        try {
            this._reader = Gio.Subprocess.new([
                '/usr/bin/python3', '-IS', this.dir.get_child('battery.py').get_path(),
                ...this._visibleRows.map(row => row.device.key),
            ], Gio.SubprocessFlags.STDOUT_PIPE);
            this._reader.communicate_utf8_async(null, null, (reader, result) => {
                if (reader !== this._reader)
                    return;
                this._reader = null;
                let samples = {};
                try {
                    const [, output] = reader.communicate_utf8_finish(result);
                    if (reader.get_successful())
                        samples = JSON.parse(output);
                } catch (error) {
                    console.error('Panel batteries: failed to read status', error);
                }
                this._update(samples);
            });
        } catch (error) {
            this._reader = null;
            console.error('Panel batteries: failed to start reader', error);
            this._update({});
        }
    }

    _update(samples) {
        const alerts = this._settings.get_boolean(ALERTS);
        const summary = [];
        for (const row of this._visibleRows) {
            const {key, name} = row.device;
            const info = describe(samples?.[key]);
            row.render(info);
            summary.push(`${name} ${info.text}, ${info.caption}`);
            if (shouldNotify(key, info, alerts))
                Main.notify(`${name} · Slabá baterie`, `Zbývá ${info.text} baterie.`);
        }
        this._button.accessible_name = summary.join('. ');
    }

    disable() {
        if (this._timer) {
            GLib.Source.remove(this._timer);
            this._timer = null;
        }
        this._reader?.force_exit();
        this._reader = null;
        this._button?.destroy();
        this._button = null;
        this._rows = null;
        this._visibleRows = null;
        this._emptyIcon = null;
        this._alerts = null;
        this._separator = null;
        this._settings = null;
    }
}
