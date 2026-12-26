.PHONY: check bundle

check:
	/usr/bin/python3 -B -m unittest -q test_battery
	gjs -m test_status.js
	glib-compile-schemas --strict --dry-run extension/schemas

bundle: check
	mkdir -p dist
	gnome-extensions pack --force --out-dir=dist \
		--extra-source=status.js --extra-source=battery.py \
		--extra-source=charging-symbolic.svg --extra-source=../LICENSE \
		--extra-source=../69-kolega-arctis-nova5.rules extension
	mv dist/panel-batteries@kolega.shell-extension.zip dist/panel-batteries.shell-extension.zip
