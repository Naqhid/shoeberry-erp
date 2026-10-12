import type { ComponentType } from "react";
import DashboardPage from "./DashboardPage";
import NPDTrackerPage from "./NPDTrackerPage";
import NPDRequestPage from "./NPDRequestPage";
import StyleColourwaysPage from "./StyleColourwaysPage";
import SampleMaterialsPage from "./SampleMaterialsPage";
import SamplePlanningPage from "./SamplePlanningPage";
import TechSpecificationPage from "./TechSpecificationPage";
import BomBotPage from "./BomBotPage";
import TechPackPage from "./TechPackPage";
import SampleProductionPage from "./SampleProductionPage";
import TestingQCPage from "./TestingQCPage";
import CustomerFeedbackPage from "./CustomerFeedbackPage";
import ApprovalsReleasePage from "./ApprovalsReleasePage";
import MasterDataPage from "./MasterDataPage";
import ReportsAnalyticsPage from "./ReportsAnalyticsPage";

export const pageComponents: Record<string, ComponentType> = {
  "Dashboard": DashboardPage,
  "NPD Tracker": NPDTrackerPage,
  "NPD Request": NPDRequestPage,
  "Style & Colourways": StyleColourwaysPage,
  "Sample Materials": SampleMaterialsPage,
  "Sample Planning": SamplePlanningPage,
  "Tech Specification": TechSpecificationPage,
  "BOM / BOT": BomBotPage,
  "Tech Pack": TechPackPage,
  "Sample Production": SampleProductionPage,
  "Testing & QC": TestingQCPage,
  "Customer Feedback": CustomerFeedbackPage,
  "Approvals & Release": ApprovalsReleasePage,
  "Master Data": MasterDataPage,
  "Reports & Analytics": ReportsAnalyticsPage,
};
