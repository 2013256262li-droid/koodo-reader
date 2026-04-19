import React from "react";
import "./tagDialog.css";
import { TagDialogProps, TagDialogState } from "./interface";
import { Trans } from "react-i18next";
import { withRouter } from "react-router-dom";
import toast from "react-hot-toast";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import DeleteIcon from "../../deleteIcon";

class TagDialog extends React.Component<TagDialogProps, TagDialogState> {
  constructor(props: TagDialogProps) {
    super(props);
    this.state = {
      tagIndex: [],
      isInput: false,
      isEntered: false,
      deleteIndex: -1,
      tagAction: "add",
    };
  }

  componentDidMount() {
    if (this.props.selectedBooks.length === 1) {
      const bookTags = ConfigService.getObjectConfig(
        this.props.selectedBooks[0],
        "bookTags",
        []
      ) as string[];
      this.setState({ tagIndex: this.tagToIndex(bookTags) });
    }
  }

  getAllBookTags = (): string[] => {
    return ConfigService.getAllListConfig("bookTags") || [];
  };

  tagToIndex = (tag: string[]): number[] => {
    let temp: number[] = [];
    if (!tag) return [];
    const allTags = this.getAllBookTags();
    for (let i = 0; i < allTags.length; i++) {
      if (tag.indexOf(allTags[i]) > -1) {
        temp.push(i);
      }
    }
    return temp;
  };

  indexToTag = (tagIndex: number[]): string[] => {
    let temp: string[] = [];
    const allTags = this.getAllBookTags();
    for (let i = 0; i < tagIndex.length; i++) {
      temp.push(allTags[tagIndex[i]]);
    }
    return temp;
  };

  handleChangeTag = (index: number) => {
    let temp: number[] = [...this.state.tagIndex];
    if (this.state.tagIndex.indexOf(index) > -1) {
      temp = [...this.state.tagIndex];
      let indexResult = temp.indexOf(index);
      temp.splice(indexResult, 1);
      this.setState({ tagIndex: temp });
    } else {
      temp.push(index);
      this.setState({ tagIndex: temp });
    }
  };

  handleAddTag = (event: any) => {
    this.setState({ isInput: false });
    if (!event.target.value) {
      return;
    }
    const allTags = this.getAllBookTags();
    if (allTags.indexOf(event.target.value) === -1) {
      ConfigService.setListConfig(event.target.value, "bookTags");
    }
    const newAllTags = this.getAllBookTags();
    const newTagIndex = newAllTags.indexOf(event.target.value);
    if (newTagIndex > -1 && this.state.tagIndex.indexOf(newTagIndex) === -1) {
      this.setState({ tagIndex: [...this.state.tagIndex, newTagIndex] }, () => {
        this.forceUpdate();
      });
    }
  };

  handleInput = () => {
    this.setState({ isInput: true }, () => {
      document.getElementById("newBookTag")?.focus();
    });
  };

  handleCancel = () => {
    this.props.handleTagDialog(false);
  };

  handleConfirm = () => {
    const selectedTags = this.indexToTag(this.state.tagIndex);

    if (this.props.selectedBooks.length === 0) {
      toast(this.props.t("Nothing to update"));
      this.handleCancel();
      return;
    }

    this.props.selectedBooks.forEach((bookKey) => {
      let currentTags = ConfigService.getObjectConfig(
        bookKey,
        "bookTags",
        []
      ) as string[];

      if (this.state.tagAction === "add") {
        const mergedTags = Array.from(new Set([...currentTags, ...selectedTags]));
        ConfigService.setObjectConfig(bookKey, mergedTags, "bookTags");
      } else if (this.state.tagAction === "remove") {
        const filteredTags = currentTags.filter(
          (tag) => !selectedTags.includes(tag)
        );
        ConfigService.setObjectConfig(bookKey, filteredTags, "bookTags");
      } else if (this.state.tagAction === "replace") {
        ConfigService.setObjectConfig(bookKey, selectedTags, "bookTags");
      }
    });

    this.props.handleTagDialog(false);
    if (this.props.isSelectBook) {
      this.props.handleSelectBook(false);
      this.props.handleSelectedBooks([]);
    }

    const actionText =
      this.state.tagAction === "add"
        ? "Tags added successfully"
        : this.state.tagAction === "remove"
        ? "Tags removed successfully"
        : "Tags updated successfully";
    toast.success(this.props.t(actionText) || actionText);

    this.props.handleFetchBooks();
  };

  renderTagList = () => {
    const allTags = this.getAllBookTags();
    if (!allTags || allTags.length === 0) {
      return (
        <div
          style={{
            fontSize: "13px",
            color: "#666",
            textAlign: "center",
            padding: "10px",
          }}
        >
          <Trans>No tags yet. Create one below.</Trans>
        </div>
      );
    }
    return allTags.map((item: string, index: number) => {
      return (
        <li
          key={item}
          className={
            this.state.tagIndex.indexOf(index) > -1
              ? "tag-list-item active-tag "
              : "tag-list-item"
          }
          style={{ margin: "4px" }}
        >
          <div
            className="center"
            onClick={() => {
              this.handleChangeTag(index);
            }}
          >
            <Trans>{item}</Trans>
          </div>
          <div className="delete-tag-container">
            {this.state.tagIndex.indexOf(index) > -1 ? (
              <DeleteIcon
                {...{
                  tagName: item,
                  mode: "bookTags",
                  index: index,
                  handleChangeTag: this.handleChangeTag,
                  t: this.props.t,
                  handleFetchNotes: () => {},
                  handleFetchBookmarks: () => {},
                  renderHighlighters: () => {},
                  handleShowDelete: () => {},
                  handleShowBookmark: () => {},
                  itemKey: "",
                  htmlBook: null,
                }}
              />
            ) : null}
          </div>
        </li>
      );
    });
  };

  render() {
    return (
      <div className="tag-dialog-container">
        <div className="tag-dialog-title">
          <Trans>Edit Tags</Trans>
        </div>

        <div className="tag-dialog-action-container">
          <div className="tag-dialog-action-text">
            <Trans>Action</Trans>
          </div>
          <select
            className="tag-dialog-action-select"
            value={this.state.tagAction}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
              this.setState({ tagAction: event.target.value });
            }}
          >
            <option value="add" className="tag-dialog-action-option">
              {this.props.t("Add tags") || "Add tags"}
            </option>
            <option value="remove" className="tag-dialog-action-option">
              {this.props.t("Remove tags") || "Remove tags"}
            </option>
            <option value="replace" className="tag-dialog-action-option">
              {this.props.t("Replace tags") || "Replace tags"}
            </option>
          </select>
        </div>

        <div className="tag-dialog-tags-container">
          <div className="tag-dialog-tags-text">
            <Trans>Tags</Trans>
          </div>
          <div className="tag-dialog-tags-list">
            <ul className="tag-container" style={{ flexWrap: "wrap", padding: "5px" }}>
              <li
                className="tag-list-item-new"
                onClick={() => {
                  this.handleInput();
                }}
                style={this.state.isInput ? { width: "80px" } : {}}
              >
                <div className="center">
                  {this.state.isInput ? (
                    <input
                      type="text"
                      name="newBookTag"
                      id="newBookTag"
                      onBlur={(event) => {
                        if (!this.state.isEntered) {
                          this.handleAddTag(event);
                        } else {
                          this.setState({ isEntered: false });
                        }
                      }}
                      onKeyDown={(event: any) => {
                        if (event.key === "Enter") {
                          this.setState({ isEntered: true });
                          this.handleAddTag(event);
                        }
                      }}
                    />
                  ) : (
                    <span className="icon-add"></span>
                  )}
                </div>
              </li>
              {this.renderTagList()}
            </ul>
          </div>
        </div>

        <div className="tag-dialog-selected-count">
          <Trans i18nKey="Total books" count={this.props.selectedBooks.length}>
            {"Selected " + this.props.selectedBooks.length + " books"}
          </Trans>
        </div>

        <div className="add-dialog-button-container">
          <div className="add-dialog-cancel" onClick={this.handleCancel}>
            <Trans>Cancel</Trans>
          </div>
          <div className="add-dialog-confirm" onClick={this.handleConfirm}>
            <Trans>Confirm</Trans>
          </div>
        </div>
      </div>
    );
  }
}

export default withRouter(TagDialog as any);
