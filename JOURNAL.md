# Journal de stage

## 2026-11-30 — Sprint 0

- **Fait :** environnement vérifié (Node v26.13.1, npm 11.20.0, Git, Docker).
- **Fait :** dépôt local `assistant-compta-whatsapp` initialisé (branche `main`, pas encore de commit).
- **Fait :** fichiers du Sprint 0 créés depuis OpenCode : `package.json`, `tsconfig.json`,
  `.gitignore`, `.env.example`, `eslint.config.mjs`, `.prettierrc`, `README.md`, `JOURNAL.md`,
  `src/hello.ts` (fichier d'exercice temporaire).
- **Appris :** sur Windows, `npm` peut être bloqué par l'ExecutionPolicy. Contournement retenu :
  `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` et utilisation de `npm.cmd`.
- **Diagnostic :** l'onglet SQLTools de VS Code n'affichait rien car `settings.json` contenait
  deux objets JSON collés (fichier invalide). Fichier réparé, mais on travaille désormais
  dans OpenCode : SQLTools est remplacé par `psql` en ligne de commande au Sprint 3.
- **Décision :** OpenCode remplace VS Code pour l'édition et l'exécution des commandes.
- **Fait :** dépendances installées (`fastify`, `dotenv`, `zod` + outils TS/ESLint/Prettier/Vitest).
  0 vulnérabilité signalée par npm.
- **Correction :** `moduleResolution: "node"` était déprécié dans la version de TypeScript
  installée → remplacé par `"nodenext"` pour `module` et `moduleResolution`.
- **Vérifications OK :** `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd run lint`
  et exécution de `dist/hello.js` (affiche `42`).
- **Remarque :** npm affiche un avertissement sur le script d'installation de `esbuild`,
  mais `tsx` fonctionne correctement → sans incidence.
- **Fait :** dépôt GitHub `Andriantsoa24/assistant-compta-whatsapp` relié en `origin`,
  premier commit poussé sur `main` (`30b1ae0`) avec la bonne identité.
- **✅ Sprint 0 terminé.**

## 2026-11-30 — Sprint 1

- **Fait :** création de `src/config.ts` (dotenv + validation Zod de `PORT` et `HOST`)
  et `src/server.ts` (instance Fastify avec logger, route `GET /health`, démarrage sécurisé).
- **Fait :** suppression du fichier d'exercice `src/hello.ts`.
- **Vérifications OK :** `typecheck`, `lint`, `build`, puis test HTTP réel :
  `GET http://127.0.0.1:3000/health` → `{"status":"ok","time":"..."}`.
- **Appris :** le premier `curl` a échoué car le serveur n'était pas encore prêt ;
  il faut laisser un court instant après le démarrage avant de tester.
- **✅ Sprint 1 terminé.**

## 2026-11-30 — Sprint 2a (simulateur local du webhook)

- **Fait :** création de `src/routes/webhook.ts` (`POST /webhooks/whapi`) et de
  `src/services/message.ts` (`extractMessage`) qui gère un payload simple et un payload
  imbriqué (`payload` / `message`). Enregistrement de la route dans `server.ts`.
- **Fait :** la route logue le corps brut, normalise le message et renvoie un écho.
  Si aucun texte n'est trouvé → réponse `400` avec un message d'erreur en français.
- **Tests OK avec curl :**
  - payload simple → `{"ok":true,"echo":"Bonjour test","phone":"261...","messageId":"msg_1"}`
  - payload imbriqué → `{"ok":true,"echo":"Lasa 25000 solika",...}`
  - sans texte → `400 {"ok":false,"error":"Texte du message introuvable dans le payload."}`
- **Appris :** sous PowerShell, `curl.exe -d '{...}'` déforme les guillemets JSON.
  Solution retenue : écrire le JSON dans un fichier temporaire puis `--data "@fichier"`.
- **Prochaine étape :** Sprint 2b — brancher le vrai webhook Whapi via un tunnel.

## 2026-11-30 — Sprint 2b (en attente)

- **Blocage :** `GET /settings` sans token renvoie `404 {"error":"Service not found"}` sur Whapi,
  mais `GET`/`PATCH /settings` avec token renvoie `400`. Diagnostic : le token récupéré par le
  script ne faisait qu'**un seul caractère** → l'en-tête `Authorization` est mal formé.
- **Cause probable :** collage dans `Read-Host -AsSecureString` sous PowerShell 5.1.
- **Mitigation :** `scripts/set-whapi-webhook.ps1` lit maintenant le token depuis le
  presse-papiers, affiche sa longueur et vérifie ses caractères (jamais le token lui-même).
- **Décision :** on met le Sprint 2b de côté et on avance sur le Sprint 3 (indépendant).
  À reprendre : relancer le tunnel Cloudflare, récupérer la nouvelle URL, relancer le script.
- **Aucun impact** sur le serveur, la route webhook locale ni la base de données.

## 2026-11-30 — Sprint 3 (PostgreSQL dans Docker)

- **Fait :** création de `docker-compose.yml` : service `db` basé sur `postgres:16-alpine`,
  conteneur `assistant-compta-db`, volume nommé `compta_pgdata`, healthcheck `pg_isready`,
  port `5432:5432`.
- **Fait :** création du `.env` local (ignoré par Git) avec
  `DATABASE_URL=postgres://compta:compta@localhost:5432/compta`, et mise à jour de
  `.env.example` (PORT, HOST, DATABASE_URL, WHAPI_TOKEN, OPENAI_API_KEY).
- **Fait :** `docker compose up -d` → image PostgreSQL 16 téléchargée, conteneur démarré,
  puis statut **healthy**.
- **Vérifications OK :**
  - `docker exec assistant-compta-db psql -U compta -d compta -c "SELECT version();"`
    → `PostgreSQL 16.16 on x86_64-pc-linux-musl`
  - `SELECT current_database(), current_user, now();` → `compta | compta | ...`
  - port `5432` accessible depuis Windows.
- **Fait :** scripts npm ajoutés : `db:up`, `db:down`, `db:logs`, `db:psql`.
- **Appris :** `psql` n'a pas besoin d'être installé sur Windows : on l'exécute **dans** le
  conteneur avec `docker exec ... psql`. C'est notre remplaçant de SQLTools.
- **Appris :** `docker compose down` supprime le conteneur mais **garde** les données ;
  seul `docker compose down -v` efface le volume (et donc la base).
- **Sécurité :** `compta/compta` est réservé au développement local. Aucun mot de passe réel
  ni clé API n'est commité.
- **Prochaine étape :** Sprint 4 — schéma SQL (tables `users`, `transactions`) et connexion
  de l'application à PostgreSQL.
- **✅ Sprint 3 terminé.**

## 2026-12-01 — Sprint 4 (schéma SQL et connexion applicative)

- **Fait :** création de `sql/001_init.sql` (ASCII uniquement, réexécutable grâce aux
  `IF NOT EXISTS`) :
  - table `users` : `id`, `phone` (unique), `language` (`mg`/`fr`), `created_at` ;
  - table `transactions` : `user_id` (clé étrangère), `message_id` (unique), `kind`
    (`expense`/`income`), `amount > 0`, `currency`, `category`, `description`, `raw_text`,
    `status` (`pending`/`confirmed`/`cancelled`), `created_at`, `confirmed_at` ;
  - index `idx_transactions_user_created`.
- **Décision :** `status='pending'` par défaut. Aucune opération n'est considérée comme
  enregistrée définitivement sans confirmation de l'utilisateur (exigence du projet).
- **Fait :** ajout du pilote `pg` (+ `@types/pg` en dev), de `src/db.ts` (pool + `checkDatabase()`),
  de `DATABASE_URL` dans la validation Zod, et de la route `GET /health/db` dans `server.ts`.
- **Fait :** script `npm.cmd run db:migrate` : `docker cp` du fichier SQL vers le conteneur,
  puis `psql -f`. Méthode choisie car PowerShell 5.1 ne gère pas la redirection `<` et écrit
  du UTF-16 avec `Set-Content`.
- **Vérifications OK :**
  - `npm.cmd run db:migrate` → `CREATE TABLE`, `CREATE TABLE`, `CREATE INDEX` ;
  - `\dt` → `transactions`, `users` ; `\d users` et `\d transactions` → colonnes, contraintes
    et clé étrangère présentes ;
  - `typecheck`, `lint`, `build` OK ;
  - `GET /health` → `200 {"status":"ok",...}` et `GET /health/db` →
    `200 {"ok":true,"time":"..."}`.
- **Appris :** après modification du code, il faut **redémarrer** le serveur pour voir la
  nouvelle route (l'ancien processus continuait à servir l'ancienne version).
- **Arbitrage :** Sprint 2b toujours en attente, mais sans impact : le Sprint 4 ne dépend pas
  de Whapi. Le tunnel devra être relancé et le webhook reconfiguré quand on reprendra le 2b.
- **Prochaine étape :** Sprint 5 — compréhension bilingue malgache/français via l'IA
  (`LLMProvider`, puis `gpt-4o-mini`), testable avec le simulateur local.
- **✅ Sprint 4 terminé.**

## 2026-12-01 — Sprint 5 (compréhension bilingue)

- **Fait :** interface `LLMProvider` dans `src/llm/provider.ts` avec schéma Zod
  `parsedOperationSchema` (`kind`, `amount`, `currency`, `category`, `description`,
  `language`, `confidence`). Une seule méthode : `parseOperation(text)`.
- **Fait :** `src/llm/mock.ts` — analyseur déterministe par mots-clés, fonctionnant **sans
  clé API**. Exemples couverts : `lasa` = dépense, `nahazo` = recette, `solika`/`essence`
  = carburant, `karama`/`salaire` = salaire. Détection de langue `mg`/`fr`.
- **Fait :** `src/llm/openai.ts` — vrai appel à `https://api.openai.com/v1/chat/completions`
  avec `gpt-4o-mini`, `temperature: 0` et `response_format: json_object`. Utilise le `fetch`
  natif de Node : **aucune dépendance supplémentaire**.
- **Fait :** `src/llm/index.ts` — fabrique qui choisit le fournisseur selon `LLM_PROVIDER`
  (`mock` par défaut, `openai` si la clé est présente).
- **Fait :** route `POST /parse` (`src/routes/parse.ts`) pour tester l'analyse sans WhatsApp.
  Réponse `400` si le champ `text` manque, `502` si le fournisseur échoue.
- **Fait :** script `npm.cmd test` (Vitest) avec 4 tests bilingues, dont les deux formulations
  équivalentes malgache/français de la même dépense.
- **Fait :** `scripts/set-openai-key.ps1` — lit la clé depuis le presse-papiers, l'écrit dans
  `.env` en UTF-8 sans BOM et passe `LLM_PROVIDER=openai`. **La clé n'est jamais affichée**
  ni envoyée dans le chat.
- **Vérifications OK :** `typecheck`, `lint`, `test` (4/4), puis requêtes HTTP réelles :
  - `Lasa 25000 solika` → `expense / 25000 / MGA / carburant / mg` ;
  - `J'ai payé 25 000 pour l'essence` → `expense / 25000 / MGA / carburant / fr` ;
  - `{}` → `400 {"ok":false,...}`.
- **Appris :** `curl.exe` ne réessaie pas une connexion refusée sans `--retry-connrefused` :
  il faut laisser le serveur finir de démarrer avant de tester.
- **Décision :** le fournisseur actif reste `mock` pour l'instant. On garde la clé OpenAI
  hors du dépôt et hors du chat ; bascule quand l'utilisateur le souhaite avec le script.
- **Prochaine étape :** Sprint 6 — workflow de confirmation (« Je confirme ») puis
  enregistrement dans `transactions`. Sprint 2b à reprendre quand tu veux (nouveau tunnel).
- **✅ Sprint 5 terminé.**

## 2026-12-01 — Sprint 6 (confirmation avant enregistrement)

- **Fait :** `src/services/conversation.ts` — machine à états en mémoire, une opération
  en attente par numéro de téléphone. Mots de confirmation : `oui`, `confirme`, `en`, `eny`,
  `manaiky`, `ok` ; mots d'annulation : `non`, `annule`, `tsia`, `foana`.
- **Règle métier respectée :** le premier message ne fait **que** proposer une confirmation
  (`action: none`). Aucune écriture en base avant le « oui ». Un « non » crée une ligne avec
  `status='cancelled'` pour garder une trace.
- **Fait :** `src/repositories/transactions.ts` :
  - `getOrCreateUser()` avec `ON CONFLICT (phone) DO UPDATE` (idempotent) ;
  - `insertTransaction()` avec `ON CONFLICT (message_id) DO NOTHING` puis récupération de
    l'id existant → un webhook rejoué ne crée pas de doublon.
- **Fait :** la route `POST /webhooks/whapi` enchaîne maintenant :
  `extractMessage` → `ConversationService` → écriture DB. Réponses enrichies de
  `saved`, `pending`, `status`, `transactionId`.
- **Correction :** PostgreSQL refusait `$9` utilisé à la fois comme `varchar` et dans un
  `CASE` (`inconsistent types deduced for parameter $9`, code `42P08`). Un cast `::text`
  a créé un conflit `text` vs `varchar` ; solution retenue : calculer `confirmed_at` côté Node
  et le passer en paramètre `$10`.
- **Vérifications OK :**
  - `typecheck`, `lint`, `test` → **8 tests passés** (4 IA + 4 workflow) ;
  - scénario malgache : `Lasa 25000 solika` → `pending=true`, 0 ligne en base ;
    puis `Eny` → `saved=true`, `status=confirmed`, 1 ligne ;
  - scénario français : `J'ai payé 5000 pour l'essence` → `pending=true` ;
    puis `Non` → `status=cancelled`, 2 lignes au total.
- **Appris :** le redémarrage du serveur vide la mémoire du workflow (les opérations en
  attente sont perdues). Pour un vrai déploiement, il faudra stocker cet état en base —
  note pour plus tard, sans incidence sur le stage.
- **Arbitrage :** Sprint 2b toujours en attente, sans impact : les tests utilisent le
  simulateur local. Le tunnel sera relancé quand on branchera le vrai WhatsApp.
- **✅ Sprint 6 terminé. Le coeur fonctionnel du projet est en place.**

## 2026-12-01 — Sprint 7 (consultation : solde et dépenses)

- **Décision :** le Sprint 2b reste mis en attente à la demande de l'utilisateur, sans impact
  sur la suite : les couches `ConversationService` et PostgreSQL sont indépendantes de Whapi.
- **Fait :** `src/services/conversation.ts` expose maintenant `StatsReader`, `StatsSummary` et
  `RecentOperation`. Une action `{ type: 'answer' }` a été ajoutée : elle répond sans écrire
  dans `transactions` et **ne consomme pas** une opération en attente de confirmation.
- **Fait :** `src/repositories/stats.ts` (`DatabaseStatsReader`) calcule
  `recettes − dépenses` sur les transactions `confirmed` d'un numéro, et retourne les
  5 dernières opérations avec date et catégorie.
- **Fait :** mots reconnus : `solde`, `balance`, `sisa`, `sold` pour le solde ;
  `lisitra`, `liste`, ou `depense`/`operations` combiné à `montre`/`voir`/`mes` pour la liste.
- **Fait :** la route `/webhooks/whapi` répond `saved:false, pending:false` pour ces commandes,
  et `server.ts` injecte le lecteur PostgreSQL dans `ConversationService`.
- **Adaptation Whapi (sans action utilisateur) :** les logs du vrai webhook ont montré le format
  `{ messages: [...] }` avec `id`, `from`, `type`, `text`, `chat_id`, `from_me`.
  `extractMessage()` lit maintenant ce format, retire les suffixes `@s.whatsapp.net`,
  ignore les messages `from_me: true` et les images de newsletters (`@unknown`, `@newsletter`).
- **Vérifications OK :**
  - `typecheck`, `lint`, `test` → **16 tests passés** (4 IA + 4 workflow + 4 stats + 4 messages) ;
  - `Solde` → `Solde : -25000 MGA (recettes 0 - depenses 25000, 1 operations confirmees).` ;
  - `Montre mes depenses` → `Dernieres operations : 1. depense 25000 MGA (carburant) - ...` ;
  - un message en attente puis `Solde` puis `Eny` → toujours `status=confirmed` (la consultation
    n'efface pas l'attente) ;
  - vrai format Whapi simulé en HTTP : `Lasa 7000 solika` → `pending=true`, puis `Eny` →
    `transactionId=13`, `status=confirmed`.
- **Appris :** Whapi envoie aussi des images de newsletters au webhook. Sans filtre, ces messages
  produisaient des réponses `400`. Le normaliseur les ignore désormais proprement.
- **Limite connue :** le serveur ne sait toujours pas **envoyer** de message WhatsApp (`POST
  /messages/text`) : les réponses sont visibles dans la réponse HTTP et les logs, pas dans le chat.
- **✅ Sprint 7 terminé.**

## 2026-12-02 — Sprint 8 (attente de confirmation persistante)

- **Problème visé :** au Sprint 6, l'opération en attente vivait dans une `Map` en mémoire.
  Redémarrer le serveur entre « Lasa 25000 solika » et « Eny » faisait perdre la confirmation.
- **Fait :** nouvelle table `sql/002_pending_operations.sql` :
  `pending_operations (phone PRIMARY KEY, payload JSONB, raw_text TEXT, created_at)`.
  Une seule attente par numéro, comme avant.
- **Fait :** `src/repositories/pending.ts` (`DatabasePendingStore`) implémente l'interface
  `PendingStore` : `get`, `set` (UPSERT `ON CONFLICT`), `delete`.
- **Fait :** `src/services/conversation.ts` utilise désormais une interface `PendingStore`
  (au lieu d'une `Map` directe). `MemoryPendingStore` reste disponible pour les tests.
- **Fait :** `server.ts` injecte `DatabasePendingStore`, et `db:migrate` applique maintenant
  les deux fichiers SQL (001 puis 002).
- **Règle métier inchangée :** rien n'est écrit dans `transactions` avant « Oui »/« Eny ».
  L'attente est seulement un brouillon ; `confirmed`/`cancelled` restent décidés à la confirmation.
- **Vérification « vrai redémarrage » OK :**
  1. `Lasa 12000 solika` → `pending=true`, ligne visible dans `pending_operations` ;
  2. serveur **arrêté puis relancé** ;
  3. `Eny` → `transactionId=18`, `status=confirmed`, attente supprimée (`count = 0`).
- **Vérifications OK :** `typecheck`, `lint`, `test` → **17 tests** (dont un test de persistance
  à travers une nouvelle instance du service), `build`, puis script complet du Bureau.
- **Appris :** un `UPSERT` (`ON CONFLICT (phone) DO UPDATE`) évite les doublons si l'utilisateur
  envoie deux messages avant de confirmer : seule la dernière opération reste en attente.
- **✅ Sprint 8 terminé.**

## 2026-12-02 - Sprint 9 (repondre dans WhatsApp)

- **Probleme vise :** le bot ne repondait que dans la reponse HTTP et les logs. Sur WhatsApp,
  l'utilisateur ne voyait rien : le parcours paraissait casse alors que la base etait correcte.
- **Fait :** nouveau module `src/whapi/reply-sender.ts` (`WhapiReplySender`) qui envoie
  `POST https://gate.whapi.cloud/messages/text` avec `{ "to": "<numero>", "body": "<reponse>" }`.
- **Trois modes via `WHAPI_SEND_MODE` :**
  `off` (aucun envoi), `dry` (affiche le message dans les logs sans appeler Whapi),
  `live` (envoi reel). Sans variable, le mode est `live` des que `WHAPI_TOKEN` est rempli,
  sinon `off`.
- **Fait :** `src/routes/webhook.ts` envoie la reponse apres le traitement (confirmation,
  solde, liste, annulation). Un echec d'envoi est journalise mais **ne fait pas echouer**
  le webhook : l'ecriture en base reste valide.
- **Fait :** `src/config.ts` lit `WHAPI_TOKEN`, `WHAPI_API_URL`, `WHAPI_SEND_MODE`
  (avec tolerance aux variables vides). `server.ts` injecte l'expediteur.
- **Securite :** le token n'apparait jamais dans les logs (test dedie).
- **Vérifications OK :** `typecheck`, `lint`, `build`, `test` -> **29 tests**
  (dont 8 tests de l'expediteur et 3 tests HTTP du webhook).
- **Preuve de bout en bout en mode `dry` :** serveur lance sur le port 3100 avec
  `WHAPI_SEND_MODE=dry`, message `Lasa 12000 solika` -> log
  `envoi WhatsApp simule` avec `payload = { to: "261377777777", body: "J'ai compris : depense de 12000 MGA (carburant). Confirmez..." }`,
  sans aucun appel a Whapi et sans ecrire de transaction.
- **Script ajoute :** `scripts/verifier-avant-test.ps1` (base, serveur local, tunnel, token,
  mode d'envoi) pour verifier en 10 secondes avant le test WhatsApp reel.
- **Sprint 2b :** toujours **en attente du test avec un autre numero** (aucun deuxieme
  telephone disponible). La simulation via l'URL publique du tunnel est deja validee
  (message -> `pending_operations` -> `Eny` -> `confirmed`).
- **Appris :** separer le transport (Whapi) du traitement metier permet de tester tout le
  parcours sans token, et de brancher le vrai envoi en changeant une seule variable.
- **Sprint 9 termine.**

## 2026-12-02 - Sprint 10 (recap mensuel)

- **Probleme vise :** le bot savait donner le solde global et les 5 dernieres operations,
  mais pas "combien j'ai depense ce mois-ci" ni "ou est parti l'argent" (par categorie).
- **Fait :** `StatsReader` gagne une methode `monthly(phone, from, to)` ; `DatabaseStatsReader`
  l'implemente avec deux requetes SQL (totaux + regroupement par categorie), uniquement sur
  les transactions `confirmed` et sur la periode demandee.
- **Fait :** `monthRange(reference, offset)` calcule les bornes du mois en heure locale
  (offset 0 = mois courant, -1 = mois precedent), avec gestion du passage d'annee.
  `monthLabel(date)` produit le libelle francais ("decembre 2026").
- **Fait :** detection des commandes dans `conversation.ts` :
  `Recap`, `Recapitulatif`, `Bilan`, `Mois`, `Mensuel`, `Resume`, `Volana` (malgache),
  plus `dernier` / `precedent` / `lasa` pour le mois precedent.
- **Reponse type :**
  `Recap de decembre 2026 : Recettes : 0 MGA / Depenses : 25000 MGA / Solde : -25000 MGA /
  1 operation confirmee / Par categorie : - carburant : 25000 MGA (1)`.
- **Regles respectees :** aucune ecriture en base, `pending:false`, et une operation en
  attente n'est **pas** consommee par un recap (test dedie).
- **Vérifications OK :** `typecheck`, `lint`, `build`, `test` -> **36 tests**
  (7 fichiers, dont 7 nouveaux tests de recap et de bornes de mois).
- **Preuve reelle :** `POST /webhooks/whapi` avec `Recap` sur le numero qui possede la
  transaction de 25000 -> reponse complete avec la categorie `carburant`.
- **Sprint 10 termine.**
