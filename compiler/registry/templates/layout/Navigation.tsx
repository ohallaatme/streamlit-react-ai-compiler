// Template for: st.navigation + st.Page + st.page_link + st.switch_page
// Skill: skill-layout
// FSD Layer: app (router.tsx lives in react-app/src/app/)
// React Target: TanStack Router route tree

// This template generates react-app/src/app/router.tsx.
// Each st.Page becomes a lazy-loaded route. Page paths are slugified from labels.
// Companion Link/navigate patterns are inlined at call sites (see PageLink.tsx, SwitchPage.tsx).

import { lazy } from 'react';
import {
  createRouter,
  createRoute,
  createRootRoute,
  Outlet,
} from '@tanstack/react-router';

// Root layout route — wraps all pages in AppShell
const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

// TODO: compiler generates one route per st.Page entry in st.navigation.
// Replace the placeholders below with the actual page routes derived from build-plan.json.

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // TODO: replace with actual page label slug, e.g. lazy(() => import('../pages/Home'))
  component: lazy(() => import('../pages/IndexPage')),
});

// TODO: add additional page routes here — one per st.Page in st.navigation
// Example:
// const analyticsRoute = createRoute({
//   getParentRoute: () => rootRoute,
//   path: '/analytics',
//   component: lazy(() => import('../pages/AnalyticsPage')),
// });

const routeTree = rootRoute.addChildren([
  indexRoute,
  // TODO: add remaining routes
]);

export const router = createRouter({ routeTree });

// TanStack Router type-safety augmentation
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
