export interface SmartDescriptionInput {
  name: string;
  categorySlug?: string;
  categoryName?: string;
  subcategoryName?: string;
  brand?: string;
  model?: string;
  condition?: "new" | "used";
}

function getCategoryDetailSentence(slugOrName: string): string {
  const s = slugOrName.toLowerCase();
  if (s.includes("brake")) {
    return "Checked for reliable braking performance, safe stopping power, and direct OEM fitment.";
  }
  if (s.includes("engine")) {
    return "Inspected for leak-free operation, proper compression, and dependable engine performance.";
  }
  if (s.includes("suspension") || s.includes("steering")) {
    return "Checked for bush/joint integrity, smooth handling, and stable road comfort.";
  }
  if (s.includes("transmission") || s.includes("clutch") || s.includes("gear")) {
    return "Inspected for smooth gear engagement, clean teeth/surfaces, and reliable power transfer.";
  }
  if (s.includes("electrical") || s.includes("light")) {
    return "Tested for proper electrical output, intact wiring connectors, and direct plug-and-play fitment.";
  }
  if (s.includes("hvac") || s.includes("cool") || s.includes("ac") || s.includes("radiator")) {
    return "Checked for efficient cooling performance, intact fins/seals, and leak-free operation.";
  }
  if (s.includes("body") || s.includes("door") || s.includes("bumper") || s.includes("mirror")) {
    return "Inspected for intact mounting brackets/clips and clean exterior fitment.";
  }
  if (s.includes("filter") || s.includes("exhaust")) {
    return "Verified for clean airflow/filtration and accurate OEM-spec replacement fitment.";
  }
  return "Quality-checked for accurate fitment, durability, and reliable daily performance.";
}

export function buildSmartProductDescription(input: SmartDescriptionInput): string {
  const partName = input.name.trim() || "Automotive Spare Part";
  const condLabel = input.condition === "new" ? "Brand New" : "Tested Used / Pre-Owned";
  const brandPart = input.brand?.trim() ? ` for ${input.brand.trim()}` : "";
  const modelPart = input.model?.trim() ? ` ${input.model.trim()}` : "";
  const catLabel = input.subcategoryName?.trim() || input.categoryName?.trim() || "";
  const categoryClause = catLabel ? ` (${catLabel})` : "";
  const categorySentence = getCategoryDetailSentence(
    `${input.categorySlug || ""} ${input.categoryName || ""} ${input.subcategoryName || ""} ${partName}`
  );

  return `${condLabel} ${partName}${categoryClause}${brandPart}${modelPart}. ${categorySentence} Supplied by HS Spare Parts, Coimbatore — ready for dispatch across India.`;
}
