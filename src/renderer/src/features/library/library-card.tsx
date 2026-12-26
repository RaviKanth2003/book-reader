// The file name without `.pdf`: a book's `data-file-stem` (F-027: the shown title can differ).
export const bookTitleOf = (fileName: string): string => fileName.replace(/\.pdf$/i, '')
