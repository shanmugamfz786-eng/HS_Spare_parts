"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderTree,
  Plus,
  Search,
  Layers,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  Compass,
  ChevronDown,
  ChevronUp,
  Tag,
  Trash2,
} from "lucide-react";
import type { AdminCategoryItem } from "@/features/admin/service";
import {
  createAdminCategoryAction,
  deleteAdminCategoryAction,
  createAdminSubcategoryAction,
  deleteAdminSubcategoryAction,
} from "@/features/admin/actions";
import {
  NAVBAR_CATEGORIES,
  ensureStockClearanceAtEnd,
  resolveCanonicalCategorySlug,
} from "@/lib/constants/navigation";

interface AdminCategoriesManagementClientProps {
  initialCategories: AdminCategoryItem[];
}

export function AdminCategoriesManagementClient({
  initialCategories,
}: AdminCategoriesManagementClientProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<AdminCategoryItem[]>(initialCategories);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedSubcategories, setExpandedSubcategories] = useState<Record<string, boolean>>({});

  // Add Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [newCatDescription, setNewCatDescription] = useState("");
  const [newCatIsTopNav, setNewCatIsTopNav] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Add Subcategory Modal State
  const [isAddSubModalOpen, setIsAddSubModalOpen] = useState(false);
  const [selectedCatSlugForSub, setSelectedCatSlugForSub] = useState<string>("");
  const [newSubName, setNewSubName] = useState("");
  const [isSubmittingSub, setIsSubmittingSub] = useState(false);
  const [subActionError, setSubActionError] = useState<string | null>(null);
  const [customSubcategoriesMap, setCustomSubcategoriesMap] = useState<Record<string, Array<{ name: string; slug: string }>>>({});

  // Delete Category Modal State
  const [categoryToDelete, setCategoryToDelete] = useState<AdminCategoryItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Delete Subcategory Modal State
  const [subcategoryToDelete, setSubcategoryToDelete] = useState<{
    category: AdminCategoryItem;
    subcategory: { name: string; slug: string };
  } | null>(null);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const [deleteSubError, setDeleteSubError] = useState<string | null>(null);
  const [deletedSubcategories, setDeletedSubcategories] = useState<Set<string>>(new Set());

  const handleOpenAddSubModalForCategory = (cat: AdminCategoryItem) => {
    setSelectedCatSlugForSub(cat.slug);
    setNewSubName("");
    setSubActionError(null);
    setIsAddSubModalOpen(true);
  };

  const handleOpenAddSubModalGeneric = () => {
    setSelectedCatSlugForSub(categories[0]?.slug || "");
    setNewSubName("");
    setSubActionError(null);
    setIsAddSubModalOpen(true);
  };

  const handleCloseAddSubModal = () => {
    if (isSubmittingSub) return;
    setIsAddSubModalOpen(false);
    setSubActionError(null);
  };

  const handleCreateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatSlugForSub) {
      setSubActionError("Please select a parent category.");
      return;
    }
    if (!newSubName.trim()) {
      setSubActionError("Please enter a subcategory name.");
      return;
    }

    const cleanSlug = newSubName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    setIsSubmittingSub(true);
    setSubActionError(null);

    try {
      const res = await createAdminSubcategoryAction({
        categorySlug: selectedCatSlugForSub,
        name: newSubName.trim(),
        slug: cleanSlug,
      });

      if (!res.success || !res.data) {
        setSubActionError(res.error || "Failed to create subcategory.");
        return;
      }

      const created = res.data;
      const catKey = selectedCatSlugForSub.toLowerCase();
      const canonKey = resolveCanonicalCategorySlug(catKey).toLowerCase();
      const subItem = { name: created.name, slug: created.slug };

      // 1. Un-delete from local deleted set if previously marked
      setDeletedSubcategories((prev) => {
        const next = new Set(prev);
        next.delete(`${catKey}:${created.slug.toLowerCase()}`);
        next.delete(`${canonKey}:${created.slug.toLowerCase()}`);
        return next;
      });

      // 2. Add to customSubcategoriesMap
      setCustomSubcategoriesMap((prev) => {
        const existing = prev[catKey] || [];
        if (existing.some((s) => s.slug.toLowerCase() === created.slug.toLowerCase())) return prev;
        return {
          ...prev,
          [catKey]: [...existing, subItem],
        };
      });

      // 3. Immediately update categories state so cat.subcategories shows this new subcategory right away!
      setCategories((prev) =>
        prev.map((c) => {
          const cSlug = c.slug.toLowerCase();
          const cCanon = resolveCanonicalCategorySlug(cSlug).toLowerCase();
          if (cSlug === catKey || cCanon === catKey || cCanon === canonKey) {
            const currentSubs = c.subcategories || [];
            if (!currentSubs.some((s) => s.slug.toLowerCase() === created.slug.toLowerCase())) {
              return {
                ...c,
                subcategories: [...currentSubs, subItem],
              };
            }
          }
          return c;
        })
      );

      setExpandedSubcategories((prev) => ({
        ...prev,
        [selectedCatSlugForSub]: true,
      }));

      const parentCat = categories.find((c) => c.slug.toLowerCase() === catKey);
      setActionSuccess(`Subcategory "${created.name}" created successfully under ${parentCat?.name || selectedCatSlugForSub}!`);
      setTimeout(() => setActionSuccess(null), 5000);
      setIsAddSubModalOpen(false);
      router.refresh();
    } catch (err: unknown) {
      setSubActionError(err instanceof Error ? err.message : "Unexpected error creating subcategory.");
    } finally {
      setIsSubmittingSub(false);
    }
  };

  // Auto-generate slug from name unless manually modified
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNewCatName(val);
    if (!isSlugManual) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setNewCatSlug(generated);
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSlugManual(true);
    setNewCatSlug(e.target.value);
  };

  const handleOpenAddModal = () => {
    setNewCatName("");
    setNewCatSlug("");
    setIsSlugManual(false);
    setNewCatDescription("");
    setNewCatIsTopNav(true);
    setActionError(null);
    setIsAddModalOpen(true);
  };

  const handleCloseAddModal = () => {
    if (isSubmitting) return;
    setIsAddModalOpen(false);
    setActionError(null);
  };

  const toggleSubcategories = (slug: string) => {
    const sLower = slug.toLowerCase();
    const canon = resolveCanonicalCategorySlug(sLower).toLowerCase();
    setExpandedSubcategories((prev) => {
      const currentState = Boolean(prev[slug] || prev[sLower] || prev[canon]);
      return {
        ...prev,
        [slug]: !currentState,
        [sLower]: !currentState,
        [canon]: !currentState,
      };
    });
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      setActionError("Category name is required.");
      return;
    }

    const slug =
      newCatSlug.trim() ||
      newCatName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await createAdminCategoryAction({
        name: newCatName.trim(),
        slug,
        description: newCatDescription.trim() || undefined,
        isTopNav: newCatIsTopNav,
      });

      if (!res.success || !res.data) {
        setActionError(res.error || "Failed to create category.");
        return;
      }

      const created = res.data.category;
      const newCatItem: AdminCategoryItem = {
        ...created,
        subcategories: [],
      };
      setCategories((prev) => {
        if (prev.some((c) => c.slug.toLowerCase() === created.slug.toLowerCase() || c.id === created.id)) {
          return prev;
        }
        return [newCatItem, ...prev];
      });

      setActionSuccess(`Category "${created.name}" created successfully!`);
      setTimeout(() => setActionSuccess(null), 5000);
      setIsAddModalOpen(false);
      router.refresh();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Unexpected error creating category.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await deleteAdminCategoryAction(categoryToDelete.slug);
      if (!res.success) {
        setDeleteError(res.error || "Failed to delete category.");
        return;
      }

      const deletedSlug = categoryToDelete.slug.toLowerCase();
      setCategories((prev) => prev.filter((c) => c.slug.toLowerCase() !== deletedSlug));
      setActionSuccess(
        `Category "${categoryToDelete.name}" and all associated subcategories have been deleted across Admin and Storefront!`
      );
      setTimeout(() => setActionSuccess(null), 6000);
      setCategoryToDelete(null);
      router.refresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Unexpected error during category deletion.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteSubcategory = async () => {
    if (!subcategoryToDelete) return;
    setIsDeletingSub(true);
    setDeleteSubError(null);

    try {
      const { category, subcategory } = subcategoryToDelete;
      const res = await deleteAdminSubcategoryAction(category.slug, subcategory.slug);
      if (!res.success) {
        setDeleteSubError(res.error || "Failed to delete subcategory.");
        return;
      }

      const key = `${category.slug.toLowerCase()}:${subcategory.slug.toLowerCase()}`;
      setDeletedSubcategories((prev) => new Set(prev).add(key));

      setCustomSubcategoriesMap((prev) => {
        const catKey = category.slug.toLowerCase();
        const existing = prev[catKey] || [];
        return {
          ...prev,
          [catKey]: existing.filter((s) => s.slug.toLowerCase() !== subcategory.slug.toLowerCase()),
        };
      });

      setCategories((prev) =>
        prev.map((c) => {
          if (c.slug.toLowerCase() === category.slug.toLowerCase()) {
            return {
              ...c,
              subcategories: (c.subcategories || []).filter(
                (s) => s.slug.toLowerCase() !== subcategory.slug.toLowerCase()
              ),
            };
          }
          return c;
        })
      );

      setActionSuccess(
        `Subcategory "${subcategory.name}" deleted successfully from ${category.name}!`
      );
      setTimeout(() => setActionSuccess(null), 5000);
      setSubcategoryToDelete(null);
      router.refresh();
    } catch (err: unknown) {
      setDeleteSubError(
        err instanceof Error ? err.message : "Unexpected error during subcategory deletion."
      );
    } finally {
      setIsDeletingSub(false);
    }
  };

  // Map subcategories strictly from DB/state categories (do NOT resurrect deleted ones from static NAVBAR_CATEGORIES)
  const categorySubcategoriesMap = useMemo(() => {
    const map = new Map<string, Array<{ name: string; slug: string }>>();
    for (const cat of categories) {
      const catKey = cat.slug.toLowerCase();
      const list: Array<{ name: string; slug: string }> = [];

      for (const s of cat.subcategories || []) {
        const key = `${catKey}:${s.slug.toLowerCase()}`;
        if (!deletedSubcategories.has(key)) {
          list.push({ name: s.name, slug: s.slug });
        }
      }

      const canonKey = resolveCanonicalCategorySlug(catKey).toLowerCase();
      const custom = [
        ...(customSubcategoriesMap[catKey] || []),
        ...(catKey !== canonKey ? (customSubcategoriesMap[canonKey] || []) : []),
      ];
      for (const c of custom) {
        const key = `${catKey}:${c.slug.toLowerCase()}`;
        if (
          !list.some((s) => s.slug.toLowerCase() === c.slug.toLowerCase()) &&
          !deletedSubcategories.has(key)
        ) {
          list.push(c);
        }
      }

      map.set(catKey, list);
    }

    for (const [slug, custom] of Object.entries(customSubcategoriesMap)) {
      const slugKey = slug.toLowerCase();
      if (!map.has(slugKey)) {
        const filtered = custom.filter(
          (s) => !deletedSubcategories.has(`${slugKey}:${s.slug.toLowerCase()}`)
        );
        map.set(slugKey, filtered);
      }
    }
    return map;
  }, [customSubcategoriesMap, categories, deletedSubcategories]);

  // Filter categories by search
  const filteredCategories = useMemo(() => {
    let result = categories;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = categories.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.slug.toLowerCase().includes(query) ||
          (c.description && c.description.toLowerCase().includes(query))
      );
    }
    return ensureStockClearanceAtEnd(result);
  }, [categories, searchQuery]);

  const totalCategories = categories.length;
  const activeCategories = categories.filter((c) => c.status === "active").length;
  const topNavCategories = categories.filter((c) => c.isTopNav).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Success Notification Banner */}
      {actionSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-emerald-800 text-sm font-semibold shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Header Section */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-ember uppercase mb-2">
            <FolderTree className="w-4 h-4 text-ember" />
            <span>Catalogue & Navigation Taxonomy</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
            Category Management
          </h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Manage all primary categories available in the HS Spare Parts storefront and create new top-level categories.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleOpenAddSubModalGeneric}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 font-bold text-sm shadow-2xs hover:border-gray-400 transition-all cursor-pointer"
          >
            <FolderTree className="w-4 h-4 text-ember" />
            <span>Add Subcategory</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ember hover:bg-ember-deep text-white font-bold text-sm shadow-sm hover:shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              Total Categories
            </span>
            <div className="p-2 rounded-lg bg-orange-50 text-ember">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-gray-900 mt-2">{totalCategories}</p>
          <p className="text-xs text-gray-400 mt-1">Storefront & catalogue categories</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              Active Categories
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-gray-900 mt-2">{activeCategories}</p>
          <p className="text-xs text-emerald-600 font-semibold mt-1">Live in catalogue</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              Storefront Top Nav
            </span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <Compass className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-gray-900 mt-2">{topNavCategories}</p>
          <p className="text-xs text-blue-600 font-semibold mt-1">Displayed in main navigation</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories by name..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-ember/20 focus:border-ember"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="text-xs font-semibold text-gray-500">
          Showing <span className="font-bold text-gray-900">{filteredCategories.length}</span> of{" "}
          <span className="font-bold text-gray-900">{totalCategories}</span> categories
        </div>
      </div>

      {/* Categories Grid */}
      {filteredCategories.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCategories.map((cat) => {
            const rawSubcategories = categorySubcategoriesMap.get(cat.slug.toLowerCase()) || [];
            const subcategories = [...rawSubcategories].sort((a, b) => {
              if (a.name.toLowerCase() === "others") return 1;
              if (b.name.toLowerCase() === "others") return -1;
              return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
            });
            const subCount = subcategories.length;
            const isExpanded = Boolean(
              expandedSubcategories[cat.slug] ||
              expandedSubcategories[cat.slug.toLowerCase()] ||
              expandedSubcategories[resolveCanonicalCategorySlug(cat.slug).toLowerCase()]
            );

            return (
              <div
                key={cat.id || cat.slug}
                className="bg-white rounded-2xl border border-gray-200 hover:border-gray-300 transition-all p-5 shadow-2xs hover:shadow-xs flex flex-col justify-between group"
              >
                <div>
                  {/* Category Header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-ember shrink-0">
                        <FolderTree className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 text-base leading-tight truncate">
                          {cat.name}
                        </h3>
                      </div>
                    </div>

                    {/* Delete Category Trigger */}
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryToDelete(cat);
                        setDeleteError(null);
                      }}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                      title={`Delete ${cat.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Badges & Actions */}
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <button
                      type="button"
                      onClick={() => toggleSubcategories(cat.slug)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 transition-colors cursor-pointer"
                    >
                      <span>{subCount} {subCount === 1 ? "subcategory" : "subcategories"}</span>
                      {subCount > 0 && (
                        isExpanded ? <ChevronUp className="w-3 h-3 text-gray-500" /> : <ChevronDown className="w-3 h-3 text-gray-500" />
                      )}
                    </button>
                    {cat.slug.toLowerCase() !== "stock-clearance" && (
                      <button
                        type="button"
                        onClick={() => handleOpenAddSubModalForCategory(cat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white text-ember border border-ember/30 hover:bg-ember hover:text-white transition-colors cursor-pointer"
                        title={`Add subcategory under ${cat.name}`}
                      >
                        <Plus className="w-3 h-3 stroke-[2.5]" />
                        <span>Add Subcategory</span>
                      </button>
                    )}
                  </div>

                  {/* Subcategories Dropdown Drawer */}
                  {isExpanded && (
                    <div className="mb-4 p-3 bg-gray-50/80 rounded-xl border border-gray-200/70 space-y-2 animate-in fade-in duration-150">
                      {subCount > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                          {subcategories.map((sub, idx) => (
                            <div
                              key={sub.slug}
                              className="group/sub flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200/90 text-xs text-gray-800 shadow-2xs hover:border-gray-300 transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 rounded-md bg-gray-100 text-gray-500 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="font-medium truncate" title={sub.name}>
                                  {sub.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSubcategoryToDelete({ category: cat, subcategory: sub });
                                  setDeleteSubError(null);
                                }}
                                className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                                title={`Delete subcategory "${sub.name}"`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-gray-400 italic">No subcategories yet. Use + Add Subcategory above to create one.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <FolderTree className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <h3 className="font-bold text-gray-700 text-sm">No categories found</h3>
          <p className="text-xs text-gray-400 mt-1">
            {searchQuery
              ? `No categories match "${searchQuery}". Try a different keyword.`
              : "No categories have been added to the catalogue yet."}
          </p>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-4 px-3 py-1.5 rounded-lg text-xs font-bold text-ember bg-orange-50 hover:bg-orange-100 transition-colors cursor-pointer"
            >
              Clear Search
            </button>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* DELETE CONFIRMATION MODAL */}
      {/* ===================================================================== */}
      {categoryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-gray-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 bg-red-50/70 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Delete Category</h3>
                  <p className="text-xs text-red-700">Cascade delete across portal and store</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isDeleting) setCategoryToDelete(null);
                }}
                disabled={isDeleting}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              {deleteError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-red-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{deleteError}</span>
                </div>
              )}

              <p className="text-sm text-gray-700">
                Are you sure you want to delete <span className="font-bold text-gray-900">&quot;{categoryToDelete.name}&quot;</span>?
              </p>

              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200/80 text-xs text-amber-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Permanent Cascade Deletion:</span>
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-800">
                  <li>This category will be permanently deleted from the database.</li>
                  <li>All associated subcategories will be permanently deleted.</li>
                  <li>It will be removed from Brands &amp; Categories management.</li>
                  <li>It will be removed from User Storefront navigation and pages.</li>
                </ul>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCategoryToDelete(null)}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs hover:shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Yes, Delete Category</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DELETE SUBCATEGORY CONFIRMATION MODAL */}
      {/* ===================================================================== */}
      {subcategoryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-gray-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 bg-red-50/70 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Delete Subcategory</h3>
                  <p className="text-xs text-red-700">Remove subcategory from navigation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isDeletingSub) setSubcategoryToDelete(null);
                }}
                disabled={isDeletingSub}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              {deleteSubError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-red-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{deleteSubError}</span>
                </div>
              )}

              <p className="text-sm text-gray-700">
                Are you sure you want to delete subcategory{" "}
                <span className="font-bold text-gray-900">&quot;{subcategoryToDelete.subcategory.name}&quot;</span> under{" "}
                <span className="font-bold text-gray-900">{subcategoryToDelete.category.name}</span>?
              </p>

              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200/80 text-xs text-amber-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Storefront &amp; Catalogue Impact:</span>
                </p>
                <p className="text-amber-800 text-[11px] leading-relaxed">
                  This subcategory will be removed from navigation drop-downs, mobile drawers, and storefront category directory listings.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setSubcategoryToDelete(null)}
                  disabled={isDeletingSub}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteSubcategory}
                  disabled={isDeletingSub}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs hover:shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isDeletingSub ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Yes, Delete Subcategory</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADD CATEGORY MODAL */}
      {/* ===================================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-gray-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-100 text-ember flex items-center justify-center">
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Add New Category</h3>
                  <p className="text-xs text-gray-500">Create a top-level catalogue category</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAddModal}
                disabled={isSubmitting}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateCategory} className="p-6 space-y-4">
              {actionError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-red-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Category Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Category Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={handleNameChange}
                  placeholder="e.g. Cooling & Climate, Exhaust Systems"
                  className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-ember/20 focus:border-ember"
                />
              </div>

              {/* Top Navigation Checkbox */}
              <div className="pt-2 border-t border-gray-100">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCatIsTopNav}
                    onChange={(e) => setNewCatIsTopNav(e.target.checked)}
                    className="w-4 h-4 text-ember rounded border-gray-300 focus:ring-ember/20"
                  />
                  <div>
                    <span className="text-xs font-bold text-gray-800">Show in Storefront Navigation</span>
                    <p className="text-[11px] text-gray-500">
                      Display this category in the main navigation bar and header dropdowns.
                    </p>
                  </div>
                </label>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleCloseAddModal}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newCatName.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-ember hover:bg-ember-deep text-white text-xs font-bold shadow-xs hover:shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Create Category</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADD SUBCATEGORY MODAL                                                 */}
      {/* ===================================================================== */}
      {isAddSubModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ember/10 flex items-center justify-center text-ember font-bold">
                  <FolderTree className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-900 tracking-tight">
                    Add Subcategory
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Create new component group under a parent category
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAddSubModal}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {subActionError && (
              <div className="flex items-center gap-2 p-3 mb-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{subActionError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubcategory} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Parent Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedCatSlugForSub}
                  onChange={(e) => setSelectedCatSlugForSub(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-ember/20 focus:border-ember"
                >
                  {categories
                    .filter((c) => c.slug.toLowerCase() !== "stock-clearance")
                    .map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Subcategory Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="e.g. Drive Shaft / Axle Shaft"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-ember/20 focus:border-ember"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleCloseAddSubModal}
                  disabled={isSubmittingSub}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSub || !newSubName.trim()}
                  className="btn-primary text-xs py-2 px-5 rounded-xl font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingSub && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Subcategory</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
