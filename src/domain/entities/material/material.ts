export type MaterialScope = { ownerId: string; languageProfileId: string };

export type MaterialSummary = {
  id: string;
  title: string;
  tags: string[];
  updatedAt: string;
  archived: boolean;
  revision: number;
};

export type Material = MaterialSummary &
  MaterialScope & {
    sourceText: string;
    sourceUrl: string | null;
    contentVersion: number;
    createdAt: string;
    deletedAt: string | null;
  };

export type MaterialDraft = {
  title: string;
  sourceText: string;
  tags: string[];
};
export type MaterialFilter = { archived: boolean; query: string };
