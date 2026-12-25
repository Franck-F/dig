# Mentora UI kit

## Icônes partagées

La palette est définie dans [`src/components/mentora/iconography.ts`](../src/components/mentora/iconography.ts) avec les icônes de `lucide-react`. Réutiliser `mentoraIcons` et `MentoraIconName` avant d’ajouter une icône locale.

| Clé | Usage |
| --- | --- |
| `filters` | Filtres et réglages de recherche |
| `sort` | Tri et pertinence |
| `category` | Domaine de mentorat |
| `availability` | Disponibilités et réservation |
| `experience` | Années d’expérience |
| `language` | Langues |
| `rating` | Avis et note |
| `remote` | À distance |
| `location` | Présentiel et lieu |
| `hybrid` | Format hybride |
| `search` | Recherche |
| `reset` | Réinitialisation |

Exemple :

```tsx
import { mentoraIcons } from '@/components/mentora/iconography';

const Icon = mentoraIcons.availability;
<Icon size={16} aria-hidden="true" />
```

## Composants réutilisables

- [`FilterField`](../src/components/mentora/FilterField.tsx) affiche un libellé de champ avec son icône accessible.
- [`FilterChoice`](../src/components/mentora/FilterField.tsx) affiche une option sélectionnable avec état `aria-pressed`.
- [`ResponsiveFilter`](../src/components/ResponsiveFilter.tsx) transforme un groupe de choix en liste compacte sur mobile.
- [`DiscoverFilters`](../src/app/mentora/discover/DiscoverFilters.tsx) compose le panneau de recherche Explorer avec les contrôles de la charte.

Les champs gardent les classes de formulaire du design system (`dz-input`, `dz-btn`) et les grilles utilisent des styles de module CSS locaux.
