import PEDSetupPage from "./PEDSetupPage";
import CustomerBrandPage from "./CustomerBrandPage";
import MaterialComponentsPage from "./MaterialComponentsPage";
import NPDStagePage from "./NPDStagePage";
import SampleTypePage from "./SampleTypePage";
import NPDActivityPage from "./NPDActivityPage";
import DepartmentTeamPage from "./DepartmentTeamPage";
import UserRolePage from "./UserRolePage";
import ApprovalMatrixPage from "./ApprovalMatrixPage";
import SizeRangePage from "./SizeRangePage";
import ColourwayPage from "./ColourwayPage";
import ConstructionProcessPage from "./ConstructionProcessPage";
import TestStandardPage from "./TestStandardPage";
import SupplierPage from "./SupplierPage";
import UnitOfMeasurePage from "./UnitOfMeasurePage";
import DocumentTypePage from "./DocumentTypePage";
export { default as PEDSetupPage } from "./PEDSetupPage";
export { default as CustomerBrandPage } from "./CustomerBrandPage";
export { default as MaterialComponentsPage } from "./MaterialComponentsPage";
export { default as NPDStagePage } from "./NPDStagePage";
export { default as SampleTypePage } from "./SampleTypePage";
export { default as NPDActivityPage } from "./NPDActivityPage";
export { default as DepartmentTeamPage } from "./DepartmentTeamPage";
export { default as UserRolePage } from "./UserRolePage";
export { default as ApprovalMatrixPage } from "./ApprovalMatrixPage";
export { default as SizeRangePage } from "./SizeRangePage";
export { default as ColourwayPage } from "./ColourwayPage";
export { default as ConstructionProcessPage } from "./ConstructionProcessPage";
export { default as TestStandardPage } from "./TestStandardPage";
export { default as SupplierPage } from "./SupplierPage";
export { default as UnitOfMeasurePage } from "./UnitOfMeasurePage";
export { default as DocumentTypePage } from "./DocumentTypePage";
import type { ComponentType } from "react";
export const masterPages: Record<string, ComponentType> = {
  "PED Setup": PEDSetupPage,
  "Customer / Brand": CustomerBrandPage,
  "Material / Components": MaterialComponentsPage,
  "NPD Stage": NPDStagePage,
  "Sample Type": SampleTypePage,
  "NPD Activity": NPDActivityPage,
  "Department / Team": DepartmentTeamPage,
  "User / Role": UserRolePage,
  "Approval Matrix": ApprovalMatrixPage,
  "Size Range": SizeRangePage,
  "Colourway": ColourwayPage,
  "Construction / Process": ConstructionProcessPage,
  "Test Standard": TestStandardPage,
  "Supplier": SupplierPage,
  "Unit of Measure": UnitOfMeasurePage,
  "Document Type": DocumentTypePage
};
