export interface TagDialogProps {
  handleTagDialog: (isShow: boolean) => void;
  selectedBooks: string[];
  isSelectBook: boolean;
  handleSelectBook: (isSelectBook: boolean) => void;
  handleSelectedBooks: (selectedBooks: string[]) => void;
  handleFetchBooks: () => void;
  t: (title: string) => string;
}
export interface TagDialogState {
  tagIndex: number[];
  isInput: boolean;
  isEntered: boolean;
  deleteIndex: number;
  tagAction: string;
}
