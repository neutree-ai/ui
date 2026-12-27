import {
  CaretDownIcon,
  CaretUpIcon,
  DotsHorizontalIcon,
  MixerHorizontalIcon,
} from "@radix-ui/react-icons";
import type { PopoverContentProps } from "@radix-ui/react-popover";
import {
  type BaseOption,
  type BaseRecord,
  type CrudFilter,
  type HttpError,
  useNavigation,
  useResource,
  type useTableProps,
} from "@refinedev/core";
import {
  type UseTableProps,
  type UseTableReturnType,
  useTable,
} from "@refinedev/react-table";
import {
  type Cell,
  type CellContext,
  type Column,
  type ColumnDef,
  type ColumnDefTemplate,
  flexRender,
  type Row,
  type TableOptionsResolved,
  type Table as TanStackTable,
} from "@tanstack/react-table";
import type React from "react";
import {
  type FC,
  isValidElement,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Table as TableUi,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Link } from "@/foundation/components/Link";
import { Loader } from "@/foundation/components/Loader";
import { LIST_POLL_QUERY_OPTIONS } from "@/foundation/lib/constant";
import { useTranslation } from "@/foundation/lib/i18n";
import { cn } from "@/foundation/lib/utils";
import {
  DeleteContext,
  DeleteProvider,
} from "@/foundation/providers/delete-provider";
import { BatchDeleteBar } from "@/foundation/scene/BatchDeleteBar";
import type { DeleteConfirmation } from "@/foundation/scene/DeleteConfirmDialog";
import { PaginationControls } from "@/foundation/scene/PaginationControls";
import { userFilters } from "@/foundation/scene/permanent-filters";
import { searchFilter, TableSearch } from "@/foundation/scene/TableSearch";
import { useColumnVisibility } from "@/foundation/scene/use-column-visibility";

// ============================================================================
// Types
// ============================================================================

export type TableListFilterOption = BaseOption & {
  icon?: React.ComponentType<{ className?: string }>;
};

type TableFilterProps<TData extends BaseRecord = BaseRecord> = {
  column: Column<TData>;
  title?: string;
  numberOfMonths?: number;
  align?: PopoverContentProps["align"];
  options?: TableListFilterOption[];
};

type ColumnProps<
  TData extends BaseRecord = BaseRecord,
  TValue = unknown,
  TError extends HttpError = HttpError,
> = {
  id: string;
  accessorKey: string;
  enableSorting?: boolean;
  enableHiding?: boolean;
  viewOptionsLabel?: string;
  header?:
    | string
    | FC<{
        table: UseTableReturnType<TData, TError>;
      }>;
  cell?: ColumnDefTemplate<CellContext<TData, TValue>>;
  children?: ReactElement;
  filter?: FC<TableFilterProps<TData>>;
};

type CustomColumnDef<TData extends BaseRecord = BaseRecord> = ColumnDef<TData> &
  Pick<ColumnProps<TData>, "filter">;

type ColumnViewOptionsMeta = {
  viewOptionsLabel?: string;
};

export const mapTableColumn = <
  TData extends BaseRecord = BaseRecord,
  TError extends HttpError = HttpError,
>({
  id,
  accessorKey,
  header,
  enableSorting,
  enableHiding,
  viewOptionsLabel,
  filter,
  cell,
}: ColumnProps<TData, unknown, TError>): CustomColumnDef<TData> => {
  const column: CustomColumnDef<TData> = {
    id,
    header,
    accessorKey,
    enableSorting: enableSorting ?? false,
    enableHiding: enableHiding ?? false,
    enableColumnFilter: true,
    enableResizing: true,
    ...(viewOptionsLabel && { meta: { viewOptionsLabel } }),
    ...((filter as FC<TableFilterProps<TData>>) && { filter }),
  } as ColumnDef<TData>;

  if (cell) {
    column.cell = cell;
  }

  return column;
};

const NO_FILTERS: CrudFilter[] = [];

/** What a column's definition depends on, apart from how it renders. */
const columnShapeOf = <TData extends BaseRecord, TError extends HttpError>({
  id,
  accessorKey,
  enableSorting,
  enableHiding,
  viewOptionsLabel,
  header,
  cell,
  filter,
}: ColumnProps<TData, unknown, TError>) => [
  id,
  accessorKey,
  enableSorting,
  enableHiding,
  viewOptionsLabel,
  typeof header === "string" ? header : typeof header,
  typeof cell,
  typeof filter,
];

/**
 * The column's props with its function header, cell and filter replaced by
 * ones that render the column's latest props, so the definition can outlive
 * the render that made it.
 */
const withLatestRenderers = <
  TData extends BaseRecord,
  TError extends HttpError,
>(
  props: ColumnProps<TData, unknown, TError>,
  latest: () => ColumnProps<TData, unknown, TError> | undefined,
): ColumnProps<TData, unknown, TError> => ({
  ...props,
  header:
    typeof props.header === "function"
      ? (context) => flexRender(latest()?.header, context)
      : props.header,
  cell:
    typeof props.cell === "function"
      ? (context) => flexRender(latest()?.cell, context)
      : props.cell,
  filter: props.filter
    ? (filterProps) => flexRender(latest()?.filter, filterProps)
    : undefined,
});

type TableProps<
  TData extends BaseRecord = BaseRecord,
  TError extends HttpError = HttpError,
> = Partial<UseTableProps<TData, TError, TData>> & {
  children?: (ReactElement<ColumnProps<TData, TError>> | false | null)[];
  showHeader?: boolean;
  showColumnVisibility?: boolean;
  enableBatchDelete?: boolean;
  /** One field, or several that any may match. */
  searchField?: string | readonly string[];
  /** Shown instead of "No results." while no filter or search is applied. */
  emptyText?: ReactNode;
  /** Shown instead of the empty text when the list could not be loaded. */
  errorText?: ReactNode;
  /** `data-testid` of every data row, for E2E locators. */
  rowTestId?: string;
  /** The row's identity as `data-row-key`, beside `rowTestId`; a resource's name by default. */
  rowKey?: (record: TData) => string;
  /** Keeps the loading row while the page waits for data besides the list. */
  loading?: boolean;
  filters?:
    | ReactElement
    | ((props: {
        filters: CrudFilter[];
        setFilters: (
          filters: CrudFilter[],
          behavior?: "merge" | "replace",
        ) => void;
      }) => ReactElement);
};

export type RowActionProps = PropsWithChildren & {
  to?: string;
  title?: string;
  asChild?: boolean;
  className?: string;
  disabled?: boolean;
  icon?: ReactNode;
  onClick?: (event: React.MouseEvent) => void;
  variant?: "default" | "destructive";
};

// ============================================================================
// Sort Action (internal)
// ============================================================================

const SortAction = <TData extends BaseRecord = BaseRecord>({
  column,
}: Pick<TableFilterProps<TData>, "column">) => {
  return (
    <div
      className="cursor-pointer"
      data-testid="sort-trigger"
      data-sort-direction={column?.getIsSorted() || "none"}
      onClick={() => {
        column?.toggleSorting(column?.getIsSorted() === "asc");
      }}
    >
      <div className="inline-flex flex-col">
        <CaretUpIcon
          className={cn(
            "-mb-1.5 w-5 h-5 text-foreground",
            column?.getIsSorted() === "asc" ? "opacity-100" : "opacity-30",
          )}
        />
        <CaretDownIcon
          className={cn(
            "-mt-1.5 w-5 h-5 text-foreground",
            column?.getIsSorted() === "desc" ? "opacity-100" : "opacity-30",
          )}
        />
      </div>
    </div>
  );
};

// ============================================================================
// Pagination (internal)
// ============================================================================

const Pagination = <TData extends BaseRecord = BaseRecord>({
  table,
}: {
  table: UseTableReturnType<TData>;
}) => {
  const { t } = useTranslation();
  const total = table.refineCore.tableQuery.data?.total ?? 0;

  return (
    <PaginationControls
      page={table.getState().pagination.pageIndex + 1}
      pageCount={table.getPageCount()}
      pageSize={table.getState().pagination.pageSize}
      onPageChange={(page) => table.setPageIndex(page - 1)}
      onPageSizeChange={(pageSize) => table.setPageSize(pageSize)}
      summary={t("table.pagination.totalItems", { total })}
    />
  );
};

// ============================================================================
// Row Actions
// ============================================================================

export const RowAction: FC<RowActionProps> = (props) => {
  return (
    <DropdownMenuItem
      className={props.className}
      data-variant={props.variant}
      disabled={props.disabled}
      asChild={!(!props.to || (!props.to && !props.children))}
      onClick={props.onClick}
    >
      {props.asChild ? (
        props.children
      ) : props.to ? (
        <Link href={props.to}>
          {props.icon ? <span className="mr-2">{props.icon}</span> : null}
          {props.title}
        </Link>
      ) : (
        <>
          {props.icon ? <span className="mr-2">{props.icon}</span> : null}
          {props.title}
        </>
      )}
    </DropdownMenuItem>
  );
};

RowAction.displayName = "RowAction";

function RowActions({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" data-testid="row-actions-trigger">
          <DotsHorizontalIcon className="h-4 w-4" />
          <span className="sr-only">{t("accessibility.openMenu")}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[160px]">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ============================================================================
// Delete / Edit / Show Actions
// ============================================================================

type DeleteActionProps = RowActionProps & {
  row: any;
  resource: string;
  title: string;
  onAfterHandle?: () => void;
  confirmation?: DeleteConfirmation;
};

export function DeleteAction({
  row,
  resource,
  title,
  disabled,
  onAfterHandle,
  confirmation,
  ...props
}: DeleteActionProps) {
  const _meta = row.metadata;
  const deleteContext = useContext(DeleteContext);

  return (
    <RowAction
      {...props}
      disabled={disabled}
      title={title}
      variant="destructive"
      onClick={() =>
        deleteContext?.updateData({
          row,
          resource,
          toogle: true,
          onAfterHandle,
          confirmation,
        })
      }
    />
  );
}

DeleteAction.displayName = "DeleteAction";

type EditActionProps = RowActionProps & {
  row: any;
  resource: string;
  title: string;
};

export function EditAction({
  row,
  resource,
  title,
  disabled,
  ...props
}: EditActionProps) {
  const navigation = useNavigation();
  const editUrl = navigation.editUrl(resource, row.metadata.name, row.metadata);

  return (
    <RowAction {...props} disabled={disabled} title={title} to={editUrl} />
  );
}

EditAction.displayName = "EditAction";

// ============================================================================
// DataTableViewOptions (internal)
// ============================================================================

export const getColumnViewOptionsLabel = <TData,>(
  column: Column<TData>,
  t: (key: string) => string,
) => {
  const meta = column.columnDef.meta as ColumnViewOptionsMeta | undefined;
  if (meta?.viewOptionsLabel) {
    return meta.viewOptionsLabel;
  }

  const header = column.columnDef.header;
  if (typeof header === "string") {
    return header;
  }

  const translatedLabel = t(column.id);
  return translatedLabel === column.id
    ? column.id.replace(/[_>-]+/g, " ").trim()
    : translatedLabel;
};

const DataTableViewOptions = <TData,>({
  table,
}: {
  table: TanStackTable<TData>;
}) => {
  const { t } = useTranslation();
  const columns = useMemo(() => {
    return table
      .getAllColumns()
      .filter(
        (column) =>
          typeof column.accessorFn !== "undefined" && column.getCanHide(),
      );
  }, [table]);

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="ml-auto hidden h-8 w-8 lg:inline-flex"
              aria-label={t("table.columns")}
              title={t("table.columns")}
            >
              <MixerHorizontalIcon className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{t("table.columns")}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-[220px]">
        <DropdownMenuLabel>{t("table.toggleColumns")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map((column) => {
          return (
            <DropdownMenuCheckboxItem
              key={column.id}
              className="capitalize"
              checked={column.getIsVisible()}
              onCheckedChange={(value) => column.toggleVisibility(value)}
            >
              {getColumnViewOptionsLabel(column, t)}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

DataTableViewOptions.displayName = "DataTableViewOptions";

// ============================================================================
// DataTableToolbar (internal)
// ============================================================================

function DataTableToolbar<TData>({
  table,
  filters,
  onSearch,
  actions,
  showColumnVisibility,
}: {
  table: TanStackTable<TData>;
  filters?: ReactNode;
  onSearch?: (search: string) => void;
  actions?: ReactNode;
  showColumnVisibility: boolean;
}) {
  if (!onSearch && !filters && !actions && !showColumnVisibility) {
    return null;
  }

  return (
    <div className="flex min-h-8 items-center justify-between gap-2">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {onSearch && <TableSearch onSearch={onSearch} />}
        {filters}
      </div>
      {(actions || showColumnVisibility) && (
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {showColumnVisibility && <DataTableViewOptions table={table} />}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Main Table Component
// ============================================================================

export function Table<
  TQueryFnData extends BaseRecord = BaseRecord,
  TData extends BaseRecord = TQueryFnData,
  TError extends HttpError = HttpError,
>({
  children,
  showHeader = true,
  showColumnVisibility = true,
  enableBatchDelete = false,
  searchField,
  emptyText,
  errorText,
  rowTestId,
  rowKey,
  columns = [],
  filters,
  loading = false,
  ...props
}: TableProps<TData, TError>) {
  const { t } = useTranslation();
  const { resource } = useResource();

  // Column visibility persistence
  const {
    columnVisibility,
    setColumnVisibility: saveColumnVisibility,
    isLoaded,
  } = useColumnVisibility(resource?.name || "");

  // Refine's useTable drops every filter that does not come from a column
  // whenever `columns` changes identity, so the definitions only change with
  // the columns' shape; headers, cells and filters render the latest props.
  const columnProps = (Array.isArray(children) ? children : [])
    // A column can be left out with `{condition && <Table.Column />}`.
    .filter((value): value is ReactElement => isValidElement(value))
    .map((value) => value.props as ColumnProps<TData, unknown, TError>);
  const latestColumns = useRef(columnProps);
  latestColumns.current = columnProps;
  const columnShape = JSON.stringify(columnProps.map(columnShapeOf));

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by the columns' shape
  columns = useMemo<ColumnDef<TData>[]>(() => {
    const cols: ColumnDef<TData>[] = [];

    if (enableBatchDelete) {
      cols.push({
        id: "_select",
        header: ({ table: tbl }) => (
          <Checkbox
            checked={
              tbl.getIsSomeRowsSelected()
                ? "indeterminate"
                : tbl.getIsAllPageRowsSelected()
            }
            onCheckedChange={(value) => tbl.toggleAllPageRowsSelected(!!value)}
            aria-label={t("table.selectAll")}
            className="translate-y-[2px]"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label={t("table.selectRow")}
            className="translate-y-[2px]"
          />
        ),
        enableSorting: false,
        enableHiding: false,
      } as ColumnDef<TData>);
    }

    cols.push(
      ...columnProps.map((props) =>
        mapTableColumn<TData, TError>(
          withLatestRenderers(props, () =>
            latestColumns.current.find((latest) => latest.id === props.id),
          ),
        ),
      ),
    );

    return cols;
  }, [columnShape, enableBatchDelete, t]);

  // Extract valid column IDs for cleanup
  const validColumnIds = useMemo(
    () => columns.map((col) => col.id as string).filter(Boolean),
    [columns],
  );

  const table = useTable({
    columns,
    ...props,
    enableRowSelection: enableBatchDelete,
    refineCoreProps: {
      ...props.refineCoreProps,
      queryOptions: {
        // A new filter or page keeps the current rows until its own arrive.
        keepPreviousData: true,
        ...(props.refineCoreProps?.queryOptions ?? LIST_POLL_QUERY_OPTIONS),
      },
    },
    initialState: {
      columnVisibility: {},
      ...props.initialState,
    },
    state: {
      columnVisibility:
        showColumnVisibility && isLoaded ? columnVisibility : {},
      ...props.state,
    },
    onColumnVisibilityChange: (updater) => {
      if (!isLoaded) return;
      saveColumnVisibility(updater, validColumnIds);
    },
  });

  // Every new filter starts again from the first page.
  const applyFilters = (
    filters: CrudFilter[],
    behavior?: "merge" | "replace",
  ) => {
    table.refineCore.setFilters(filters, behavior);
    table.setPageIndex(0);
  };

  // Refine keeps a copy of the first permanent filters in its own state, so
  // a permanent filter the page later drops would keep narrowing the list.
  const permanent = props.refineCoreProps?.filters?.permanent ?? NO_FILTERS;
  const appliedPermanent = useRef(permanent);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs for a new permanent list only
  useEffect(() => {
    const previous = appliedPermanent.current;
    if (JSON.stringify(previous) === JSON.stringify(permanent)) return;
    appliedPermanent.current = permanent;
    // From the current state, not this render's: a search may have been applied since.
    table.refineCore.setFilters((current) => userFilters(current, previous));
    table.setPageIndex(0);
  }, [permanent]);

  const tableOptions = useMemo<TableOptionsResolved<TData>>(
    () => table.options,
    [table],
  );

  const isFilterable = useMemo<boolean>(
    () =>
      Boolean(tableOptions.enableColumnFilters || tableOptions?.enableFilters),
    [tableOptions],
  );

  return (
    <DeleteProvider>
      <div className="space-y-4" data-testid="table">
        <DataTableToolbar
          table={table}
          onSearch={
            searchField
              ? (search) => applyFilters([searchFilter(searchField, search)])
              : undefined
          }
          showColumnVisibility={showColumnVisibility}
          filters={
            typeof filters === "function"
              ? filters({
                  filters: table.refineCore.filters,
                  setFilters: applyFilters,
                })
              : filters
          }
          actions={
            enableBatchDelete ? (
              <BatchDeleteBar
                selectedRows={table.getSelectedRowModel().rows}
                onDeleted={() => table.resetRowSelection()}
              />
            ) : undefined
          }
        />
        <div className="rounded-md border border-border">
          {/* The row-selection column is unshifted to the front, so `:first-child`
              addresses it and nothing else. Matching on `:has([role=checkbox])`
              alone would also clamp any future data column that happens to
              render a checkbox. Column sizing is expressed here rather than
              through TanStack's `size`, which this table never reads. */}
          <TableUi className="[&_td:first-child:has([role=checkbox])]:w-12 [&_td:first-child:has([role=checkbox])]:min-w-12 [&_td:first-child:has([role=checkbox])]:max-w-12 [&_th:first-child:has([role=checkbox])]:w-12 [&_th:first-child:has([role=checkbox])]:min-w-12 [&_th:first-child:has([role=checkbox])]:max-w-12">
            {showHeader && (
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const columnDef = header.column
                        .columnDef as CustomColumnDef<TData>;
                      return (
                        <TableHead key={header.id} className="break-keep">
                          <div className="inline-flex flex-row items-center gap-x-2.5">
                            {header.isPlaceholder
                              ? null
                              : flexRender(
                                  header.column.columnDef.header,
                                  header.getContext(),
                                )}
                            {tableOptions.enableSorting &&
                              columnDef.enableSorting && (
                                <SortAction column={header.column} />
                              )}
                            {isFilterable &&
                              columnDef?.filter?.({
                                column: header.column,
                                title: t("table.filter", {
                                  column: columnDef.header,
                                }),
                              })}
                          </div>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
            )}
            <TableBody data-testid="table-body">
              {loading || table.refineCore.tableQuery.isLoading ? (
                <TableRow data-testid="table-loading">
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-nowrap"
                  >
                    <div className="flex items-center justify-center flex-row">
                      <Loader className="h-4 text-primary" />
                    </div>
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row: Row<TData>) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                    data-testid={rowTestId}
                    data-row-key={
                      rowTestId &&
                      (rowKey
                        ? rowKey(row.original)
                        : (row.original as { metadata?: { name?: string } })
                            .metadata?.name)
                    }
                  >
                    {row.getVisibleCells().map((cell: Cell<TData, unknown>) => (
                      // Text that may wrap anywhere elsewhere would let the
                      // column shrink to one character here.
                      <TableCell
                        key={cell.id}
                        className="text-nowrap [&_*]:[overflow-wrap:normal]"
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow data-testid="table-empty">
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center"
                  >
                    {errorText && table.refineCore.tableQuery.isError
                      ? errorText
                      : emptyText &&
                          userFilters(table.refineCore.filters, permanent)
                            .length === 0
                        ? emptyText
                        : t("table.noResults")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </TableUi>
        </div>
        <Pagination table={table} />
      </div>
    </DeleteProvider>
  );
}

// ============================================================================
// Table sub-component assignments
// ============================================================================

const TableColumn = <
  TData extends BaseRecord = BaseRecord,
  TError extends HttpError = HttpError,
>(
  props: ColumnProps<TData, TError>,
) => {
  return props.children;
};

Table.Column = TableColumn;
Table.Actions = RowActions;
Table.EditAction = EditAction;
Table.DeleteAction = DeleteAction;

Table.displayName = "Table";

// ============================================================================
// Default Sorters
// ============================================================================

export const defaultSorters: useTableProps<any, any, any>["sorters"] = {
  initial: [
    {
      field: "metadata->creation_timestamp",
      order: "desc",
    },
  ],
};
