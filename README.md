# Assistant comptable WhatsApp bilingue malgache-français

Projet de stage : assistant conversationnel WhatsApp capable de comprendre des opérations
comptables en malgache et en français, de les confirmer avec l'utilisateur, puis de les
stocker dans PostgreSQL.

## État actuel

Sprint 0 : environnement TypeScript + Git initialisé.

## Commandes

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run dev      # à partir du Sprint 1
```

## Configuration

Copier `.env.example` vers `.env`, puis renseigner les vraies clés (Whapi, OpenAI).
Le fichier `.env` ne doit jamais être commité.
