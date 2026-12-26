const CAPTIONS = {
    loading: 'Checking battery…',
    charging: 'Charging',
    online: 'On battery',
    offline: 'Disconnected',
    unplugged: 'USB receiver not connected',
    denied: 'USB receiver access denied',
    unavailable: 'Battery level unavailable',
};

export function describe(sample) {
    const {state, percent} = sample ?? {};
    const charging = state === 'charging';
    if ((!charging && state !== 'online') ||
        !Number.isInteger(percent) || percent < 0 || percent > 100) {
        return {
            text: '—', level: 0, tone: 'unknown',
            caption: state === 'online' || charging ? CAPTIONS.unavailable
                : CAPTIONS[state] ?? CAPTIONS.unavailable,
        };
    }

    let tone = 'normal';
    if (charging)
        tone = 'charging';
    else if (percent <= 10)
        tone = 'critical';
    else if (percent <= 20)
        tone = 'low';

    return {
        text: `${percent} %`, level: percent / 100, tone,
        caption: percent === 100 ? 'Fully charged' : CAPTIONS[state],
    };
}

// Keep the latch across screen locks and brief radio dropouts.
const warned = new Set();
export function shouldNotify(id, info, enabled) {
    if (info.tone === 'charging' || info.level >= 0.25)
        warned.delete(id);
    if (!enabled || warned.has(id) || !['low', 'critical'].includes(info.tone))
        return false;
    warned.add(id);
    return true;
}
