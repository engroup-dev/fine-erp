import React from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthorizedRoute } from "../components/AuthorizedRoute";
import { AssemblyOrdersPage } from "../pages/furniture/AssemblyOrdersPage";
import { NewAssemblyOrderPage } from "../pages/furniture/NewAssemblyOrderPage";
import { AssemblyOrderDetailPage } from "../pages/furniture/AssemblyOrderDetailPage";

/**
 * Manufacturing invoices (assembly orders), mounted at /manufacturing-invoices.
 * Opening one needs create-manufacturing-invoices on top of the view.
 */
export const ManufacturingInvoiceRoutes: React.FC = () => (
  <Routes>
    <Route index element={<AssemblyOrdersPage />} />
    <Route
      path="new"
      element={
        <AuthorizedRoute permission="create-manufacturing-invoices|create-furniture">
          <NewAssemblyOrderPage />
        </AuthorizedRoute>
      }
    />
    <Route path=":id" element={<AssemblyOrderDetailPage />} />
  </Routes>
);

/** Links to the old /furniture/assembly paths land on the same invoice. */
export const FurnitureRoutes: React.FC = () => {
  const { pathname } = useLocation();
  return <Navigate to={pathname.replace(/^\/furniture(\/assembly)?/, "/manufacturing-invoices")} replace />;
};
