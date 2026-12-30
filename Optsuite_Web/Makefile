# Sets up and launches the site.
#
#   make          create frontend/.env if missing, install packages, launch the site
#   make help     the other commands

ifeq ($(OS),Windows_NT)
# Pin cmd.exe so recipes behave the same from PowerShell, cmd, and Git Bash.
SHELL := cmd.exe
.SHELLFLAGS := /c
COPY = copy $(subst /,\,$(1)) $(subst /,\,$(2)) >NUL
RMDIR = if exist $(subst /,\,$(1)) rmdir /s /q $(subst /,\,$(1))
else
COPY = cp $(1) $(2)
RMDIR = rm -rf $(1)
endif

WEB := frontend
ENV_FILE := $(WEB)/.env
NPM_STAMP := $(WEB)/node_modules/.package-lock.json

.DEFAULT_GOAL := dev
.PHONY: dev env install build clean help

dev: $(ENV_FILE) $(NPM_STAMP)
	cd $(WEB) && npm run dev

env: $(ENV_FILE)

install: $(NPM_STAMP)

# No prerequisites on purpose: an existing .env is never overwritten.
$(ENV_FILE):
	$(call COPY,$(WEB)/.env.example,$@)
	@echo Created $@. Add your Supabase URL and key there to use accounts and reports.

# npm writes node_modules/.package-lock.json on every install.
$(NPM_STAMP): $(WEB)/package.json $(WEB)/package-lock.json
	cd $(WEB) && npm install

build: $(ENV_FILE) $(NPM_STAMP)
	cd $(WEB) && npm run build

clean:
	$(call RMDIR,$(WEB)/node_modules)
	$(call RMDIR,$(WEB)/dist)

help:
	@echo make          - set up what is missing and launch the site
	@echo make env      - create frontend/.env, keeping an existing one
	@echo make install  - install the frontend packages
	@echo make build    - build the site into frontend/dist
	@echo make clean    - remove node_modules and dist, keeping .env
