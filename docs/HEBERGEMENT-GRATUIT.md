# Vérification : tout en ligne pour 0 €

Vérifié en décembre 2026. Les offres gratuites changent : relis cette page une fois par an.

| Besoin | Service | Coût | Limite à connaître |
|---|---|---|---|
| Héberger le code | GitHub (dépôt **public**) | 0 € | Aucune pour un usage perso |
| Mettre le site en ligne | GitHub Pages | 0 € | **Le dépôt doit être public** (Pages sur dépôt privé = GitHub Pro, payant). 1 Go de site, 100 Go de trafic/mois |
| Adresse du site | `https://seiben007.github.io` | 0 € | Un nom de domaine perso (ex. `tonnom.fr`) coûte ~10 €/an : **optionnel**, on s'en passe |
| Mise en ligne automatique | GitHub Actions | 0 € | Illimité sur dépôt public |
| Formulaire de contact → e-mail (+ pièces jointes) | FormSubmit | 0 € | sans compte ni clé, pièces jointes 10 Mo au total, activation unique par e-mail au premier envoi |
| Chatbot « Aymeric ? » : relais IA | Cloudflare Workers + Workers AI + Groq | 0 € | offres gratuites sans carte ; secours Pollinations sans compte |
| Apps Python (IA, ML, data) | Streamlit Community Cloud | 0 € | Ressources modestes, l'appli « s'endort » sans visite et se réveille en ~30 s |
| Robots planifiés (veille IA) | GitHub Actions (cron) | 0 € | Illimité sur dépôt public |
| Base de données + connexion (Kanban) | Supabase offre gratuite | 0 € | Pause après ~1 semaine d'inactivité, relance en 1 clic |
| IA générative (chatbot, résumés) | Google Gemini API ou Groq, offres gratuites | 0 € | Quotas par minute/jour : suffisant pour une démo. **Ne jamais mettre de carte bancaire** pour rester à 0 € |

## Ce qu'on évite volontairement
- **Hugging Face Spaces** : en 2026, l'hébergement gratuit d'applis (CPU Basic) semble réservé aux comptes payants. Seuls les sites statiques restent gratuits → on utilise Streamlit à la place.
- **API Claude / OpenAI** : payantes à l'usage → on utilise les offres gratuites de Gemini ou Groq pour les démos.
- **Nom de domaine perso** : payant, pas nécessaire.
- **Vercel / Netlify** : gratuits aussi, gardés en plan B si besoin.

## Règles pour rester à 0 €
1. Ne jamais enregistrer de carte bancaire sur un de ces services.
2. Les clés d'API vont dans les « secrets » (GitHub, Streamlit), jamais dans le code.
3. Garder le dépôt public.
