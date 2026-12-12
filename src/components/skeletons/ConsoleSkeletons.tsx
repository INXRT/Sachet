"use client";

import { Skeleton } from "@/components/ui/skeleton";

export function DispatchDeskSkeleton() {
  return (
    <div
      className="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Loading dispatch desk"
    >
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Skeleton className="h-[146px] rounded-[22px] opacity-60" />
        <Skeleton className="h-[146px] rounded-[22px] opacity-60" />
        <Skeleton className="h-[146px] rounded-[22px] opacity-60" />
        <Skeleton className="h-[146px] rounded-[22px] opacity-60" />
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Skeleton className="col-span-12 h-[310px] rounded-[22px] opacity-60 xl:col-span-4" />
        <Skeleton className="col-span-12 h-[310px] rounded-[22px] opacity-60 xl:col-span-8" />
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Skeleton className="col-span-12 h-[420px] rounded-[22px] opacity-60 lg:col-span-5" />
        <Skeleton className="col-span-12 h-[420px] rounded-[22px] opacity-60 lg:col-span-7" />
      </div>
    </div>
  );
}

export function MemoryDossierSkeleton() {
  return (
    <div
      className="flex flex-col gap-4"
      aria-busy="true"
      aria-label="Loading vehicle memory"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 rounded-2xl opacity-60" />
        <Skeleton className="h-20 rounded-2xl opacity-60" />
        <Skeleton className="h-20 rounded-2xl opacity-60" />
      </div>
      <Skeleton className="h-44 w-full rounded-2xl opacity-60" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Skeleton className="h-28 rounded-2xl opacity-60" />
        <Skeleton className="h-28 rounded-2xl opacity-60" />
      </div>
    </div>
  );
}
