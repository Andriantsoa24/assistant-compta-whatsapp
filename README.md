# Assistant comptable WhatsApp bilingue malgache-français

Projet de stage : assistant conversationnel WhatsApp capable de comprendre des opérations
comptables en malgache et en français, de les confirmer avec l'utilisateur, puis de les
stocker dans PostgreSQL.

## État actuel

- Sprint 0 : environnement TypeScript + Git initialisé.
- Sprint 1 : serveur Fastify + route `GET /health`.
- Sprint 2a : route `POST /webhooks/whapi` + simulateur local.
- Sprint 2b : configuration du vrai webhook Whapi — **en attente** (problème de token).
- Sprint 3 : PostgreSQL dans Docker — **fait**.

## Commandes

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run dev
```

## Base de données (Docker)

```powershell
npm.cmd run db:up     # démarrer PostgreSQL
npm.cmd run db:psql   # ouvrir une console psql
npm.cmd run db:logs   # voir les logs
npm.cmd run db:down   # arrêter le conteneur (les données restent)
```

Identifiants de développement (définis dans `docker-compose.yml`) :

```
user     : compta
password : compta
database : compta
host     : localhost
port     : 5432
```

## Configuration

Copier `.env.example` vers `.env`, puis renseigner les vraies clés (Whapi, OpenAI).
Le fichier `.env` ne doit jamais être commité.
