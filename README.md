# HB+ — application web

Application React 19 + Vite, avec Supabase.

## Développer dans GitHub (sans installer VS Code sur ton ordinateur)

Le dépôt est configuré pour **GitHub Codespaces** : un environnement de développement VS Code dans le navigateur.

### Ouvrir le projet

1. Ouvre la branche de développement : https://github.com/Logaaneeo/hbplus/tree/feature/of-crm-lms-foundation
2. Clique sur le bouton vert **Code**.
3. Ouvre l'onglet **Codespaces**.
4. Clique sur **Create codespace on feature/of-crm-lms-foundation**.
5. Attends la préparation initiale : les dépendances Node sont installées automatiquement.
6. Le serveur Vite démarre et le port 5173 est transféré. Ouvre l'onglet **Ports** dans VS Code si l'aperçu ne s'ouvre pas automatiquement, puis clique sur l'icône navigateur à côté du port 5173.

Tu retrouves alors l'éditeur VS Code, le terminal, l'explorateur de fichiers et l'aperçu de HB+ dans le navigateur.

### Connexion Supabase

HB+ a besoin de deux variables d'environnement pour fonctionner :

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Pour les rendre disponibles dans le Codespace, configure-les dans les paramètres de ton compte GitHub :

1. Clique sur ta photo de profil, puis **Settings**.
2. Dans **Code, planning, and automation**, ouvre **Codespaces**.
3. Dans **Codespaces secrets**, clique sur **New secret**.
4. Crée `VITE_SUPABASE_URL`, puis `VITE_SUPABASE_ANON_KEY`.
5. Pour chaque secret, autorise l'accès au dépôt `Logaaneeo/hbplus`.
6. Redémarre le Codespace après avoir ajouté les secrets pour qu'ils soient chargés.

Tu peux aussi créer un fichier local `.env.local` à la racine du projet dans le Codespace. Ce fichier est ignoré par Git et ne sera pas envoyé dans le dépôt.

**Sécurité :** ne mets jamais de clé `service_role`, de mot de passe ou de secret serveur dans une variable `VITE_*` ou dans le code. Seule la clé publique/anon Supabase est prévue côté navigateur.

### Commandes utiles

```bash
npm run dev -- --host 0.0.0.0
npm run build
npm run lint
```

Le serveur de développement utilise le port 5173.

## Développement de la fondation CRM + LMS OF

Les évolutions en cours sont isolées sur la branche `feature/of-crm-lms-foundation`. Elles ne sont pas déployées en production. Les migrations Supabase doivent être testées avant toute application sur la base de production.
