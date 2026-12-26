// Run with gjs -m test_status.js
import {describe, shouldNotify} from './extension/status.js';

function check(actual, expected) {
    if (actual !== expected)
        throw new Error(`Expected ${expected}, got ${actual}`);
}

const online = percent => describe({state: 'online', percent});
const charging = percent => describe({state: 'charging', percent});
for (const state of ['unavailable', 'denied', 'offline', 'unplugged'])
    check(describe({state, percent: 99}).text, '—');
for (const percent of [null, '90', -1, 101, 2.5])
    check(online(percent).tone, 'unknown');
check(online(0).text, '0 %');
check(online(10).tone, 'critical');
check(online(20).tone, 'low');
check(online(21).tone, 'normal');
check(charging(9).tone, 'charging');
check(online(100).caption, 'Fully charged');
check(online(53).caption, 'On battery');
check(charging(70).caption, 'Charging');
check(describe({state: 'loading'}).caption, 'Checking battery…');
check(describe({state: 'unplugged'}).caption, 'USB receiver not connected');
check(describe({state: 'offline'}).caption, 'Disconnected');
check(describe({state: 'denied'}).caption, 'USB receiver access denied');
check(describe({state: 'unavailable'}).caption, 'Battery level unavailable');

const mouse = info => shouldNotify('mouse', info, true);
check(shouldNotify('mouse', online(20), false), false);
check(mouse(online(20)), true);
check(mouse(online(19)), false);
check(shouldNotify('headset', online(19), true), true);
check(mouse(describe({state: 'offline'})), false);
check(mouse(online(10)), false);
check(mouse(online(24)), false);
check(mouse(online(19)), false);
check(mouse(online(25)), false);
check(mouse(online(20)), true);
check(mouse(charging(12)), false);
check(mouse(online(18)), true);
print('Status display and alert checks passed.');
