# Panel Batteries

[English](README.md) · [Stáhnout pro GNOME 51](https://github.com/VaclavKlima/PanelBatteries/releases/latest/download/panel-batteries.shell-extension.zip) · [Jak přidat zařízení](docs/adding-a-device.md)

Rozšíření ukazuje v horním panelu GNOME stav baterie myši **Logitech G502 LIGHTSPEED** a sluchátek **SteelSeries Arctis Nova 5**. Kliknutím na procenta otevřeš přehled nabíjení, upozornění a výběr zařízení.

![Myš na 53 % a nabíjející se sluchátka na 45 %](docs/panel.png)

## Výběr zařízení

V nabídce **Zobrazená zařízení** vypni myš nebo sluchátka, pokud je nepoužíváš. Skryté zařízení zmizí z panelu i přehledu. Rozšíření nebude číst jeho baterii ani na ni upozorňovat. Volba zůstane uložená i po odhlášení. Když skryješ obě zařízení, v panelu zůstane malá ikona baterie, přes kterou můžeš výběr kdykoli změnit.

![Přepínače zařízení se zapnutou myší a vypnutými sluchátky](docs/mouse-only.png)

Stav se obnovuje každých 30 sekund a při otevření nabídky. Zelený blesk znamená nabíjení. Pomlčka označuje chybějící údaj.

Volba **Upozornit při 20 %** zapne jednorázové upozornění pro každé zařízení, kterému při používání na baterii zbývá 20 % nebo méně. Po zahájení nabíjení nebo dosažení alespoň 25 % se upozornění znovu aktivuje. Při 10 % se číslo zbarví červeně.

## Instalace

Otestováno na Bazzite s GNOME Shell 51.2 a Waylandem na Linuxu x86-64. Čtečka používá standardní knihovnu systémového Pythonu v `/usr/bin/python3`. Běží s právy uživatele a nepotřebuje síť ani službu na pozadí.

1. Stáhni [panel-batteries.shell-extension.zip](https://github.com/VaclavKlima/PanelBatteries/releases/latest/download/panel-batteries.shell-extension.zip). Ve složce se staženým souborem spusť

   ```sh
   gnome-extensions install ./panel-batteries.shell-extension.zip
   ```

2. Ulož si práci, odhlas se z GNOME a znovu se přihlas. Zamknutí obrazovky běžící relaci zachová. Rozšíření pak zapni ve Správci rozšíření nebo příkazem

   ```sh
   gnome-extensions enable panel-batteries@kolega
   ```

3. Otevři **Zobrazená zařízení** a vyber, co chceš sledovat. Pokud máš jen myš, vypni sluchátka a další krok můžeš přeskočit.

Pro aktualizaci použij `gnome-extensions install --force ./panel-batteries.shell-extension.zip` a znovu se přihlas do GNOME.

### Přístup k přijímači sluchátek

Myš poskytuje stav baterie přes ovladač HID++. Sluchátka vyžadují bezdrátový USB přijímač `1038:2232` s rozhraním `03`. Samotný nabíjecí kabel nestačí.

Pokud vidíš **Chybí přístup k USB přijímači**, prohlédni si [přiložené pravidlo udev](69-kolega-arctis-nova5.rules). Aktivnímu místnímu uživateli povolí čtení i zápis na ovládacím rozhraní přijímače. Čtečka odesílá pouze dotaz na stav. V systému se systemd a udev nainstaluj pravidlo jednou a potom přijímač odpoj a znovu připoj.

```sh
ext="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/panel-batteries@kolega"
sudo install -m 0644 "$ext/69-kolega-arctis-nova5.rules" /etc/udev/rules.d/
sudo udevadm control --reload
```

### Když něco nefunguje

- **Odpojeno** znamená, že zařízení není dostupné. U sluchátek zkontroluj, zda jsou zapnutá a připojená k přijímači.
- **USB přijímač není připojen** znamená, že čtečka nenašla podporovaný přijímač. Jeho identifikátor ověříš příkazem `lsusb -d 1038:2232`.
- Stav rozšíření zobrazí `gnome-extensions info panel-batteries@kolega`. Po nastavení proměnné `ext` podle příkladu výše zkus `/usr/bin/python3 -IS "$ext/battery.py" mouse`. Pro sluchátka nahraď `mouse` slovem `headset`.
- Rozšíření odebereš příkazem `gnome-extensions uninstall panel-batteries@kolega`. Pokud jsi instaloval volitelné pravidlo a už ho nepotřebuješ, odstraň pouze `/etc/udev/rules.d/69-kolega-arctis-nova5.rules`, znovu načti pravidla a připoj přijímač.

## Vývoj

V kořenové složce projektu spustíš testy bez hardwaru příkazem `make check`. Příkaz `make bundle` navíc vytvoří instalační soubor `dist/panel-batteries.shell-extension.zip`. Potřebuješ GNU Make, Python 3.11 nebo novější, GJS, `glib-compile-schemas` a `gnome-extensions`.

### Jak přidat další zařízení

1. Zjisti, jestli Linux hlásí baterii v `/sys/class/power_supply/*/uevent`. Pro výběr zařízení použij název modelu. Číslo v názvu složky se může při dalším připojení změnit.
2. Do [battery.py](extension/battery.py) přidej funkci, která vrátí třeba `reading(76, True)` pro nabíjející se baterii na 76 %. V tabulce `READERS` ji zaregistruj jako `"keyboard": keyboard`. Vynech závorky, aby se funkce volala až při čtení viditelného zařízení.
3. V [extension.js](extension/extension.js) přidej do seznamu `DEVICES` položku `{key: 'keyboard', name: 'Moje klávesnice', icon: 'input-keyboard-symbolic'}`. Klíč musí být stejný jako v Pythonu. V nabídce se automaticky objeví i přepínač pro klávesnici.
4. Podle [úplného příkladu s bezdrátovou klávesnicí](docs/adding-a-device.md) přidej test s ukázkovými daty. Spusť `make bundle` a aktualizuj rozšíření z nového ZIPu.

Do žádostí o podporu dalšího modelu uveď typ zařízení, připojení a dostupné údaje o baterii. Vynech sériová čísla a adresy Bluetooth.

## Poděkování a licence

Formát odpovědi sluchátek vychází z [implementace Nova 5 v HeadsetControl](https://github.com/Sapd/HeadsetControl/blob/7690dc46f2053c22ce40993fdeeeb22b9806855d/lib/devices/steelseries_arctis_nova_5.hpp). Panel Batteries funguje samostatně. Snímky zachycují rozšíření v GNOME s ukázkovými hodnotami.

Projekt je dostupný pod [GNU GPL verze 3 nebo novější](LICENSE) (`GPL-3.0-or-later`).
