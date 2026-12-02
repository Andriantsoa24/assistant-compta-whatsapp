# Guide de test — sans VS Code

Tout se passe dans le **terminal OpenCode (PowerShell)**. Tu n'as **pas besoin d'ouvrir VS Code** :
le code est déjà écrit, ton rôle ici est seulement de **lancer des commandes et de lire les résultats**.

---

## 0. Les trois services à connaître

| Service | À quoi ça sert | Commande pour le lancer |
|---|---|---|
| **PostgreSQL** (Docker) | stocke les utilisateurs et transactions | garder **Docker Desktop ouvert**, puis `npm.cmd run db:up` |
| **Serveur Fastify** | reçoit les messages sur le port 3000 | `npx.cmd tsx src/server.ts` |
| **Tunnel Cloudflare** | rend le serveur accessible à Whapi | `cloudflared tunnel --url http://localhost:3000` |

Vérification rapide dans le terminal :

```powershell
cd "C:\Users\hp\Documents\Projet par défaut\assistant-compta-whatsapp"
docker compose ps
curl.exe -s -o NUL -w "local=%{http_code}\n" http://127.0.0.1:3000/health
curl.exe -s -o NUL -w "tunnel=%{http_code}\n" https://leone-toward-incl-kitty.trycloudflare.com/health
```

Tu dois voir :

```
assistant-compta-db ... Up (healthy)
local=200
tunnel=200
```

---

## Méthode A (recommandée) : un seul double-clic

Sur ton **Bureau**, double-clique sur **« Tester le projet »**.

Une fenêtre s'ouvre et enchaîne **toutes les vérifications** :

```
===== 0. Prerequis =====
OK    serveur local /health = 200
OK    tunnel /health = 200

===== 1. Tests automatises (Sprint 5, 6, 7, 8, 9 et 10) =====
Test Files  7 passed (7)
Tests       36 passed (36)

===== 2. Sprint 1 - routes de sante =====
GET /health    -> HTTP 200
GET /health/db -> HTTP 200

===== 3. Sprint 5 - analyse bilingue /parse =====
POST /parse -> HTTP 200  expense / 25000 / MGA / carburant

===== 4. Sprint 6 - confirmation avant ecriture =====
lignes en base avant = 2
1) message -> saved:false, pending:true
lignes en base apres le message = 2   <- inchangé, c'est la règle
2) Eny     -> status:confirmed, +1 ligne
3) message FR -> pending:true
4) Non     -> status:cancelled

===== 5. Sprint 7 - consultation =====
Solde            -> HTTP 200  Solde : -25000 MGA ...
Liste operations -> HTTP 200  Dernieres operations : ... carburant

===== 6. Sprint 8 - attente persistante en base =====
1) message -> pending:true, attente dans PostgreSQL
2) Eny     -> status:confirmed, attente effacee

===== 7. Sprint 9 - reponse preparee pour WhatsApp =====
reponse du bot -> J'ai compris : depense de 9000 MGA (carburant). Confirmez...
mode d'envoi   -> off (ou live si WHAPI_TOKEN est rempli)

===== 8. Sprint 10 - recap mensuel =====
Recap -> HTTP 200  Recap de decembre 2026 : Depenses : 25000 MGA ... carburant

===== 9. Sprint 2b - webhook via le tunnel =====
POST via tunnel -> HTTP 200

===== 10. Base de donnees finale =====
... plusieurs lignes ...

===== RESULTAT =====
OK Tous les tests automatises passent.
```

👉 Si tu vois `OK ... RESULTAT`, **tout fonctionne**.

---

## Méthode B : tester sprint par sprint, à la main

### Sprint 0 et 1 — l'outillage et le serveur

```powershell
cd "C:\Users\hp\Documents\Projet par défaut\assistant-compta-whatsapp"
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
curl.exe -s http://127.0.0.1:3000/health
```

Attendu : aucun texte rouge, `17 passed (17)`, puis
`{"status":"ok",...}`.

### Sprint 3 et 4 — PostgreSQL

```powershell
npm.cmd run db:psql
```

Dans `compta=#` :

```sql
\dt
SELECT count(*) FROM users;
SELECT status, count(*) FROM transactions GROUP BY status;
```

Attendu : les tables `users` et `transactions` existent.
Le `compta-#` signifie juste que psql attend le `;` — ce n'est pas une erreur.
Sors avec `\q`.

Autre vérification sans ouvrir psql :

```powershell
curl.exe -s http://127.0.0.1:3000/health/db
```

Attendu : `{"ok":true,...}`.

### Sprint 5 — l'analyse bilingue

PowerShell 5.1 abîme les guillemets avec `curl.exe -d '{...}'`, donc on écrit le JSON dans un fichier :

```powershell
$json = '{"text":"Lasa 25000 solika"}'
[System.IO.File]::WriteAllText("$env:TEMP\parse.json", $json, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/parse -H "Content-Type: application/json" --data-binary "@$env:TEMP\parse.json"
```

Attendu :

```json
{"ok":true,"provider":"mock-bilingue","input":"Lasa 25000 solika","operation":{"kind":"expense","amount":25000,"currency":"MGA","category":"carburant","language":"mg","confidence":0.65}}
```

Tu peux remplacer par une phrase française :
`"J'ai payé 25 000 pour l'essence"` → `language:"fr"`, `amount:25000`.

### Sprint 6 — confirmation avant enregistrement

**Étape 1 : le message** (rien ne doit être écrit) :

```powershell
$before = docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT count(*) FROM transactions;"
$msg1 = '{"phone":"261300000099","text":"Lasa 25000 solika","messageId":"demo-1"}'
[System.IO.File]::WriteAllText("$env:TEMP\msg1.json", $msg1, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\msg1.json"
docker exec assistant-compta-db psql -U compta -d compta -t -A -c "SELECT count(*) FROM transactions;"
```

Attendu : `"saved":false,"pending":true` et **le même nombre de lignes** avant/après.

**Étape 2 : la confirmation** :

```powershell
$msg2 = '{"phone":"261300000099","text":"Eny","messageId":"demo-2"}'
[System.IO.File]::WriteAllText("$env:TEMP\msg2.json", $msg2, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\msg2.json"
```

Attendu : `"saved":true,"status":"confirmed"` et **+1 ligne** en base.

**Étape 3 : l'annulation** (même principe avec `Non` / `Tsia`) → `status:"cancelled"`.

### Sprint 7 — solde et liste des dépenses

Utilise le **même numéro** que celui que tu as confirmé au Sprint 6 (ici `261300000099`) :

```powershell
$solde = '{"phone":"261300000099","text":"Solde","messageId":"demo-solde"}'
[System.IO.File]::WriteAllText("$env:TEMP\solde.json", $solde, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\solde.json"
```

Attendu : `"saved":false,"pending":false` et une réponse du type
`Solde : -25000 MGA (recettes 0 - depenses 25000, 1 operations confirmees).`

Pour la liste :

```powershell
$liste = '{"phone":"261300000099","text":"Montre mes depenses","messageId":"demo-liste"}'
[System.IO.File]::WriteAllText("$env:TEMP\liste.json", $liste, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\liste.json"
```

Attendu : `Dernieres operations :` puis une ligne avec `carburant`.
💡 Si tu avais une opération en attente, elle **reste** en attente après ces commandes.

### Sprint 8 — l'attente survit au redémarrage

**Étape 1 :** envoie une opération, puis regarde la table des attentes :

```powershell
$msg8 = '{"phone":"261300000088","text":"Lasa 9000 solika","messageId":"demo8-1"}'
[System.IO.File]::WriteAllText("$env:TEMP\msg8.json", $msg8, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\msg8.json"
docker exec assistant-compta-db psql -U compta -d compta -c "SELECT phone, raw_text FROM pending_operations;"
```

Attendu : `pending:true` et une ligne `261300000088 | Lasa 9000 solika`.

**Étape 2 :** arrête le serveur (`Ctrl+C`), relance-le (`npx.cmd tsx src/server.ts`),
puis confirme :

```powershell
$msg9 = '{"phone":"261300000088","text":"Eny","messageId":"demo8-2"}'
[System.IO.File]::WriteAllText("$env:TEMP\msg9.json", $msg9, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\msg9.json"
```

Attendu : `"saved":true,"status":"confirmed"` **même après le redémarrage** — c'est la preuve
que l'attente était bien en base. La table `pending_operations` est alors vide.

### Sprint 9 — la réponse part dans WhatsApp

Le bot n'écrit plus seulement dans les logs : il peut envoyer sa réponse au numéro qui a écrit.

**Étape 1 — vérifie le mode d'envoi :**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verifier-avant-test.ps1
```

| Ce que tu vois | Signification |
|---|---|
| `WHAPI_TOKEN absent` | le bot ne peut pas répondre dans WhatsApp (la base fonctionne quand même) |
| `mode d'envoi : off` | aucun envoi |
| `mode d'envoi : dry` | le message est seulement écrit dans les logs |
| `mode d'envoi : live` | envoi réel dans WhatsApp |

**Étape 2 — test à blanc (aucune clé nécessaire), mode `dry` :**

1. dans `.env`, ajoute `WHAPI_SEND_MODE=dry` puis relance le serveur ;
2. envoie `Lasa 12000 solika` (tunnel ou `curl.exe`) ;
3. dans le terminal du serveur, tu dois voir :
   ```
   envoi WhatsApp simule (WHAPI_SEND_MODE=dry)
   payload: {"to":"2613...","body":"J'ai compris : depense de 12000 MGA (carburant). Confirmez..."}
   ```

**Étape 3 — passage en réel (la clé API) :**

1. dans le panneau Whapi, sur la page du canal, clique sur le bouton qui **copie la clé API** ;
2. **double-clique sur `installer-token.cmd`** à la racine du projet ;
3. le script lit le presse-papiers, écrit `WHAPI_TOKEN` dans `.env` (la clé n'est jamais
   affichée, ni enregistrée dans l'historique), teste la clé auprès de Whapi, puis relance
   le serveur tout seul ;
4. à la fin tu dois voir :
   ```
   OK    la cle est acceptee par Whapi (HTTP 200)
   OK    serveur relance, http://127.0.0.1:3000/health = 200
   OK    le bot est maintenant en mode LIVE : il repondra vraiment dans WhatsApp
   ```

⚠️ **Ne colle jamais la clé dans un message du chat, ni dans un fichier versionné.** Le
script `installer-token.cmd` fait tout en local ; `.env` est déjà ignoré par git.

💡 Un échec d'envoi ne casse jamais l'enregistrement : la transaction reste en base, et
l'erreur est seulement notée dans les logs.

### Sprint 10 — le récap mensuel

Trois commandes à tester depuis le même numéro (aucune écriture en base) :

```powershell
$recap = '{"phone":"261300000001","text":"Recap","messageId":"demo10-1"}'
[System.IO.File]::WriteAllText("$env:TEMP\recap.json", $recap, [System.Text.UTF8Encoding]::new($false))
curl.exe -s -X POST http://127.0.0.1:3000/webhooks/whapi -H "Content-Type: application/json" --data-binary "@$env:TEMP\recap.json"
```

Attendu (le numéro `261300000001` a une dépense confirmée de 25000) :

```
Recap de decembre 2026 :
Recettes : 0 MGA
Depenses : 25000 MGA
Solde : -25000 MGA
1 operation confirmee

Par categorie :
- carburant : 25000 MGA (1)
```

Autres formulations reconnues :

| Message | Effet |
|---|---|
| `Recap` / `Bilan` / `Resume` | récap du mois en cours |
| `Bilan volana` (malgache) | récap du mois en cours |
| `Recap mois dernier` / `Bilan volana lasa` | récap du mois précédent |

💡 Un `Recap` **ne consomme pas** une opération en attente : tu peux demander le récap entre
`Lasa 9000 solika` et `Eny`, la confirmation fonctionne toujours ensuite.

### Sprint 2b — le vrai WhatsApp

1. Envoie un message depuis **un autre numéro** vers `261385350625` :
   ```
   Lasa 25000 solika
   ```
2. Envoie ensuite :
   ```
   Eny
   ```
3. Vérifie en base :

```powershell
npm.cmd run db:psql
```

```sql
SELECT t.id, u.phone, t.kind, t.amount, t.status
FROM transactions t JOIN users u ON u.id = t.user_id
ORDER BY t.id;
```

💡 Le numéro connecté (`261385350625`) ne peut pas s'envoyer de message à lui-même : utilise
un autre numéro (un ami, même à distance : il n'a pas besoin d'être à côté de toi — tu peux
lui dicter les 2 messages au téléphone).

💡 Avant le test, lance `.\scripts\verifier-avant-test.ps1` : il vérifie la base, le serveur,
le tunnel et le mode d'envoi en 10 secondes.

💡 Avec `WHAPI_TOKEN` rempli (Sprint 9), le bot **répond** maintenant dans WhatsApp.
Sans token, la preuve reste dans la réponse HTTP, les logs et la base.

---

## Récapitulatif des sprints

| Sprint | Ce qui est testé | Preuve attendue |
|---|---|---|
| 0 | Node, npm, Git | `npm.cmd --version` fonctionne |
| 1 | `/health` | HTTP 200 |
| 2 | `/webhooks/whapi` (simulateur) | HTTP 200, message normalisé |
| 3 | PostgreSQL | `Up (healthy)` sur 5432 |
| 4 | Tables + `/health/db` | `\dt` affiche 2 tables, `ok:true` |
| 5 | Analyse bilingue | `expense / 25000 / MGA / carburant / mg` |
| 6 | Confirmation + base | `saved:false` puis `saved:true`, `confirmed` / `cancelled` |
| 7 | Solde + liste | `Solde : -25000 MGA` et `Dernieres operations` |
| 8 | Attente persistante | attente dans `pending_operations`, `Eny` OK après redémarrage |
| 9 | Réponse dans WhatsApp | log `envoi WhatsApp simule` (dry) ou message reçu dans WhatsApp (live) |
| 10 | Récap mensuel | `Recap de decembre 2026` + totaux + `carburant : 25000 MGA (1)` |
| 2b | Vrai WhatsApp | message reçu puis ligne en base (+ réponse visible si `WHAPI_TOKEN`) |

---

## Problèmes fréquents

| Symptôme | Cause | Solution |
|---|---|---|
| `connection refused` | serveur pas lancé | `npx.cmd tsx src/server.ts` |
| `Missing script: "db:psql"` | mauvais dossier | `cd "C:\Users\hp\Documents\Projet par défaut\assistant-compta-whatsapp"` |
| `compta-#` | psql attend le `;` | tape `;` puis Entrée |
| `curl.exe` mange les guillemets | PowerShell 5.1 | utilise un fichier JSON avec `--data-binary @fichier` |
| `npm` refusé | ExecutionPolicy | utilise toujours `npm.cmd` / `npx.cmd` |
| tunnel `404` ou `502` | URL périmée | relance `cloudflared tunnel --url http://localhost:3000` et reconfigure le webhook |
| le bot enregistre mais ne répond pas dans WhatsApp | `WHAPI_TOKEN` vide ou `WHAPI_SEND_MODE=off` | lance `.\scripts\verifier-avant-test.ps1`, remplis `WHAPI_TOKEN` puis relance le serveur |
| `Up 13 hours (healthy)` | tout va bien | rien à faire ✅ |

---

## Petit nettoyage (facultatif)

Les tests ajoutent des lignes dans la base. Pour repartir propre :

```powershell
docker exec assistant-compta-db psql -U compta -d compta -c "DELETE FROM transactions WHERE message_id LIKE 'test-%' OR message_id LIKE 'whapi-test-%';"
docker exec assistant-compta-db psql -U compta -d compta -c "DELETE FROM pending_operations;"
```

⚠️ Ne supprime pas les lignes `s6_msg_*` si tu veux garder la preuve des premiers tests.
