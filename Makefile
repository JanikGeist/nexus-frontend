.PHONY: install dev build lint start stop

install:
	npm install

dev:
	npm run dev

build:
	npm run build

lint:
	npm run lint

start:
	docker compose up -d

stop:
	docker compose down
