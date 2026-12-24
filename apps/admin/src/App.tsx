import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { useAuth } from './lib/auth';
import { Login, SetPassword } from './pages/Login';
import { Shell, nav } from './Shell';
import { Skeleton } from './ui';

const page = <K extends string>(load: () => Promise<Record<K, () => React.ReactNode>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }));
const catalog = () => import('./pages/Catalog');
const commerce = () => import('./pages/Commerce');
const inventory = () => import('./pages/Inventory');
const customers = () => import('./pages/Customers');
const admin = () => import('./pages/Admin');
const loyalty = () => import('./pages/Loyalty');

const pages = {
  '/dashboard': page(() => import('./pages/Dashboard'), 'Dashboard'),
  '/agenda': page(() => import('./pages/Schedule'), 'Schedule'),
  '/planos': page(() => import('./pages/Plans'), 'Plans'),
  '/avaliacoes': page(() => import('./pages/Reviews'), 'Reviews'),
  '/pdv': page(() => import('./pages/Pos'), 'Pos'),
  '/vendas': page(commerce, 'Sales'),
  '/caixa': page(commerce, 'Cash'),
  '/clientes': page(customers, 'Customers'),
  '/clientes/:id': page(customers, 'CustomerDetail'),
  '/resgates': page(loyalty, 'Redemptions'),
  '/recompensas': page(loyalty, 'Rewards'),
  '/fidelidade': page(loyalty, 'LoyaltyRules'),
  '/servicos': page(catalog, 'Services'),
  '/produtos': page(catalog, 'Products'),
  '/categorias': page(catalog, 'Categories'),
  '/estoque': page(inventory, 'Stock'),
  '/inventario': page(inventory, 'InventoryCount'),
  '/compras': page(inventory, 'Purchases'),
  '/fornecedores': page(inventory, 'Suppliers'),
  '/relatorios': page(() => import('./pages/Reports'), 'Reports'),
  '/funcionarios': page(admin, 'Team'),
  '/configuracoes': page(admin, 'Settings'),
  '/auditoria': page(admin, 'Audit'),
};

function Start() {
  const { can } = useAuth();
  const first = nav.flatMap((g) => g.items).find((i) => can(i.permission));
  return <Navigate to={first?.to ?? '/pdv'} replace />;
}
const router = createBrowserRouter([
  { path: '/definir-senha', element: <SetPassword /> },
  {
    element: <Shell />,
    children: [
      ...Object.entries(pages).map(([path, Page]) => ({
        path,
        element: (
          <Suspense fallback={<Skeleton className="h-96" />}>
            <Page />
          </Suspense>
        ),
      })),
      { path: '*', element: <Start /> },
    ],
  },
]);

export function App() {
  const { status } = useAuth();
  if (location.pathname === '/definir-senha') return <RouterProvider router={router} />;
  if (status === 'loading')
    return (
      <div className="grid min-h-dvh place-items-center">
        <Skeleton className="size-12" />
      </div>
    );
  if (status !== 'in') return <Login denied={status === 'denied'} />;
  return <RouterProvider router={router} />;
}
