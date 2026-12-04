.PHONY: check-env install build install-service uninstall-service start stop restart status logs

SERVICE := broker-dashboard
CONFIG_HOME := $(or $(XDG_CONFIG_HOME),$(HOME)/.config)
DATA_HOME := $(or $(XDG_DATA_HOME),$(HOME)/.local/share)
STATE_HOME := $(or $(XDG_STATE_HOME),$(HOME)/.local/state)
UNIT_DIR := $(CONFIG_HOME)/systemd/user
ENV_FILE := $(CONFIG_HOME)/$(SERVICE)/env
# A % in a unit file starts a systemd specifier.
UNIT_PATH := $(subst %,%%,$(PATH))

check-env:
	@test -f $(ENV_FILE) || { echo "Create $(ENV_FILE) first, from .env.example"; exit 1; }

install:
	pnpm install --frozen-lockfile

build: install
	pnpm build

install-service: check-env build
	mkdir -p $(UNIT_DIR)
	mkdir -p -m 700 $(STATE_HOME)/$(SERVICE) $(DATA_HOME)/$(SERVICE)
	sed -e 's|@CHECKOUT@|$(CURDIR)|g' -e 's|@PATH@|$(UNIT_PATH)|g' \
		-e 's|@CONFIG_HOME@|$(CONFIG_HOME)|g' -e 's|@DATA_HOME@|$(DATA_HOME)|g' -e 's|@STATE_HOME@|$(STATE_HOME)|g' \
		deploy/$(SERVICE).service > $(UNIT_DIR)/$(SERVICE).service
	systemctl --user daemon-reload
	systemctl --user enable $(SERVICE)
	systemctl --user restart $(SERVICE)
	loginctl enable-linger

uninstall-service:
	systemctl --user disable --now $(SERVICE)
	rm -f $(UNIT_DIR)/$(SERVICE).service
	systemctl --user daemon-reload

start stop restart:
	systemctl --user $@ $(SERVICE)

status:
	-systemctl --user status $(SERVICE)

logs:
	journalctl --user -u $(SERVICE) -f
