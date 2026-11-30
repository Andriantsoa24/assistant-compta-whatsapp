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
