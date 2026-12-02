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
- Sprint 4 : schéma SQL + connexion applicative — **fait**.
- Sprint 5 : analyse bilingue via `LLMProvider` (simulateur actif) — **fait**.
- Sprint 6 : workflow de confirmation + enregistrement en base — **fait**.
- Sprint 7 : consultation du solde et des dernières opérations — **fait**.
- Sprint 8 : opérations en attente stockées dans PostgreSQL — **fait** (elles survivent à un redémarrage).
- Sprint 9 : envoi des réponses dans WhatsApp (`POST /messages/text`) — **fait** en mode
  `off` / `dry` / `live` (le mode `live` s'active tout seul dès que `WHAPI_TOKEN` est rempli).
- Sprint 10 : récap mensuel (`Récap` / `Bilan`) avec totaux et catégories — **fait**.
- Sprint 2b : webhook Whapi réel — **en attente** (le format `messages[]` est reconnu et le
  webhook est configuré ; il reste à faire un test avec un **autre** numéro WhatsApp).

## Commandes

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run dev
```

## Base de données (Docker)

```powershell
npm.cmd run db:up       # démarrer PostgreSQL
npm.cmd run db:migrate  # appliquer sql/001_init.sql et sql/002_pending_operations.sql
npm.cmd run db:psql     # ouvrir une console psql
npm.cmd run db:logs     # voir les logs
npm.cmd run db:down     # arrêter le conteneur (les données restent)
```

Routes de vérification :

```
GET  /health      -> {"status":"ok",...}
GET  /health/db   -> {"ok":true,"time":"..."}   (503 si la base est indisponible)
POST /parse       -> {"text":"Lasa 25000 solika"} analyse le message (sans WhatsApp)
POST /webhooks/whapi -> workflow complet : comprehension, confirmation, stockage
                        + commandes "Solde" / "Montre mes depenses"
```

## Parcours d'une opération

1. `Lasa 25000 solika` → le bot répond qu'il a compris et **demande confirmation**
   (`saved: false`, `pending: true`) ; **rien n'est écrit en base**.
2. `Eny` / `Oui` → la ligne est créée avec `status = confirmed`.
3. `Tsia` / `Non` → la ligne est créée avec `status = cancelled` (trace de l'annulation).

Un même `messageId` ne crée jamais de doublon.

### Commandes de consultation (Sprint 7)

- `Solde` / `Balance` / `Sisa` → recettes − dépenses **confirmées**, avec le nombre d'opérations.
- `Montre mes dépenses` / `Liste des opérations` → les 5 dernières opérations confirmées.
- `Récap` / `Bilan` / `Bilan volana` → **récap du mois en cours** : recettes, dépenses, solde,
  nombre d'opérations et total **par catégorie** (Sprint 10).
- `Récap mois dernier` / `Bilan volana lasa` → même récap sur le mois précédent.
- Ces commandes ne modifient pas la base (`saved: false`, `pending: false`)
  et ne consomment pas une opération en attente de confirmation.

Le webhook comprend aussi le vrai format Whapi (`messages: [...]`) : le numéro est lu dans
`from`, le texte dans `text`, et l'identifiant dans `id`. Les messages envoyés par le bot
lui-même et les images de newsletters sont ignorés.

### Attente de confirmation persistante (Sprint 8)

L'opération en attente n'est plus gardée en mémoire : elle est écrite dans la table
`pending_operations` (clé = numéro de téléphone). Si le serveur redémarre entre le message
et le « Oui »/« Eny », la confirmation fonctionne toujours. La table est vidée pour ce numéro
dès que l'opération est confirmée ou annulée.

### Réponses dans WhatsApp (Sprint 9)

Chaque réponse du bot est aussi envoyée au numéro qui a écrit, via
`POST https://gate.whapi.cloud/messages/text`. Trois modes avec `WHAPI_SEND_MODE` :

| Mode | Effet |
|---|---|
| `off` | aucun envoi (défaut quand `WHAPI_TOKEN` est vide) |
| `dry` | affiche dans les logs le message qui aurait été envoyé, sans appeler Whapi |
| `live` | envoi réel (défaut dès que `WHAPI_TOKEN` est rempli) |

Un échec d'envoi **ne fait jamais échouer** le webhook : l'opération reste enregistrée en
base, et l'erreur est seulement notée dans les logs. Le token n'est jamais écrit dans les logs.

## Analyse bilingue (IA)

Deux fournisseurs sont disponibles via `LLM_PROVIDER` dans `.env` :

- `mock` (par défaut) : analyse par mots-clés, **aucune clé requise** ;
- `openai` : appel réel à `gpt-4o-mini`.

Pour activer OpenAI sans exposer ta clé :

1. copie ta clé dans le presse-papiers ;
2. lance :
   ```powershell
   powershell -ExecutionPolicy Bypass -File "C:\Users\hp\Documents\Projet par défaut\assistant-compta-whatsapp\scripts\set-openai-key.ps1"
   ```
3. relance le serveur.

La clé est écrite uniquement dans `.env` (ignoré par Git). Pour revenir au simulateur,
remplace `LLM_PROVIDER=openai` par `LLM_PROVIDER=mock` dans `.env`.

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

Pour la clé Whapi, le plus simple est de la copier depuis le panneau Whapi puis de
double-cliquer sur **`installer-token.cmd`** : le script lit le presse-papiers, écrit la clé
dans `.env` sans l'afficher, vérifie qu'elle est acceptée, puis relance le serveur.

| Variable | Rôle |
|---|---|
| `WHAPI_TOKEN` | clé API du canal Whapi (page du canal → « API key » → copier) |
| `WHAPI_API_URL` | adresse de l'API, `https://gate.whapi.cloud` par défaut |
| `WHAPI_SEND_MODE` | `off`, `dry` ou `live` ; vide = automatique selon `WHAPI_TOKEN` |
