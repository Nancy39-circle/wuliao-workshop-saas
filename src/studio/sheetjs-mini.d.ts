declare const XLSX: {
  read(data: ArrayBuffer, options: { type: "array" }): {
    SheetNames: string[];
    Sheets: Record<string, object | undefined>;
  };
  utils: { sheet_to_csv(sheet: object, options: { FS: string; blankrows: boolean }): string };
};
export default XLSX;
