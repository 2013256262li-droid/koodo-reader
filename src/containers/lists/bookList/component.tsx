import React from "react";
import "./booklist.css";
import BookCardItem from "../../../components/bookCardItem";
import BookListItem from "../../../components/bookListItem";
import BookCoverItem from "../../../components/bookCoverItem";
import BookModel from "../../../models/Book";
import { BookListProps, BookListState } from "./interface";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import { Redirect, withRouter } from "react-router-dom";
import ViewMode from "../../../components/viewMode";
import SelectBook from "../../../components/selectBook";
import { Trans } from "react-i18next";
import Book from "../../../models/Book";
import { isElectron } from "react-device-detect";
import DatabaseService from "../../../utils/storage/databaseService";
declare var window: any;
let currentBookMode = "home";
function getBookCountPerPage() {
  const container = document.querySelector(
    ".book-list-container"
  ) as HTMLElement;
  if (!container) return 24; // fallback
  const containerWidth = container.clientWidth;
  const containerHeight = container.clientHeight;
  const bookWidth = 133;
  const bookHeight = 201;
  const columns = Math.max(1, Math.floor(containerWidth / bookWidth));
  const rows = Math.max(1, Math.floor(containerHeight / bookHeight)) + 2;
  return columns * rows;
}

class BookList extends React.Component<BookListProps, BookListState> {
  private scrollContainer: React.RefObject<HTMLUListElement>;
  private visibilityChangeHandler: ((event: Event) => void) | null = null;
  private resizeHandler: (() => void) | null = null;

  constructor(props: BookListProps) {
    super(props);
    this.scrollContainer = React.createRef();
    this.state = {
      favoriteBooks: Object.keys(
        ConfigService.getAllListConfig("favoriteBooks")
      ).length,
      isHideShelfBook:
        ConfigService.getReaderConfig("isHideShelfBook") === "yes",
      displayedBooksCount: 24,
      isLoadingMore: false,
      fullBooksData: [],
      cardScale: parseFloat(ConfigService.getReaderConfig("cardScale") || "1"),
      readingStatusFilter: ConfigService.getReaderConfig("readingStatusFilter") || "",
      formatFilter: ConfigService.getReaderConfig("formatFilter") || "",
      tagFilter: JSON.parse(ConfigService.getReaderConfig("tagFilter") || "[]"),
      isFilteredEmpty: false,
    };
  }
  UNSAFE_componentWillMount() {
    this.props.handleFetchBooks();
  }

  async componentDidMount() {
    if (!this.props.books || !this.props.books[0]) {
      return <Redirect to="manager/empty" />;
    }
    this.setState({
      displayedBooksCount: getBookCountPerPage(),
    });

    // 保存 resize 监听器引用
    this.resizeHandler = () => {
      //recount the book count per page when the window is resized
      this.props.handleFetchBooks();
    };
    window.addEventListener("resize", this.resizeHandler);

    // 设置滚动监听器
    this.setupScrollListener();

    // 保存 visibilitychange 监听器引用
    this.visibilityChangeHandler = async (event) => {
      if (document.visibilityState === "visible" && !isElectron) {
        await this.handleFinishReading();
      }
    };
    document.addEventListener("visibilitychange", this.visibilityChangeHandler);

    if (isElectron) {
      const { ipcRenderer } = window.require("electron");
      ipcRenderer.on("reading-finished", async (event: any, config: any) => {
        this.handleFinishReading();
      });
    }

    // 初始加载完整的书籍数据
    await this.loadFullBooksData();
  }

  componentWillUnmount() {
    // 清理滚动监听器
    this.cleanupScrollListener();

    // 清理 resize 监听器
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
      this.resizeHandler = null;
    }

    // 清理 visibilitychange 监听器
    if (this.visibilityChangeHandler) {
      document.removeEventListener(
        "visibilitychange",
        this.visibilityChangeHandler
      );
      this.visibilityChangeHandler = null;
    }

    // 清理 IPC 监听器
    if (isElectron) {
      const { ipcRenderer } = window.require("electron");
      ipcRenderer.removeAllListeners("reading-finished");
    }
  }

  componentDidUpdate(prevProps: BookListProps, prevState: BookListState) {
    if (
      prevProps.books !== this.props.books ||
      prevProps.searchResults !== this.props.searchResults ||
      prevProps.isSearch !== this.props.isSearch ||
      prevProps.mode !== this.props.mode ||
      prevProps.shelfTitle !== this.props.shelfTitle
    ) {
      this.setState({
        displayedBooksCount: getBookCountPerPage(),
        isLoadingMore: false,
      });
      this.props.handleLoadMore(false);
      if (this.scrollContainer.current) {
        this.scrollContainer.current.scrollTop = 0;
      }
      this.loadFullBooksData();
    }
    if (
      prevState.readingStatusFilter !== this.state.readingStatusFilter ||
      prevState.formatFilter !== this.state.formatFilter ||
      JSON.stringify(prevState.tagFilter) !== JSON.stringify(this.state.tagFilter)
    ) {
      this.loadFullBooksData();
      this.saveFilters();
    }
  }

  // 从数据库加载完整的书籍数据
  loadFullBooksData = async () => {
    const { books } = this.handleBooks();
    const displayedBooks = books.slice(0, this.state.displayedBooksCount);

    const fullBooksData: Book[] = [];
    for (let i = 0; i < displayedBooks.length; i++) {
      const book = await DatabaseService.getRecord(
        displayedBooks[i].key,
        "books"
      );
      if (book) {
        fullBooksData.push(book);
      }
    }

    this.setState({ fullBooksData });
  };
  handleFinishReading = async () => {
    if (!this.scrollContainer.current) return;
    if (
      this.scrollContainer.current &&
      this.scrollContainer.current.scrollTop > 100
    ) {
      //ignore if the scroll is not at top
    } else {
      this.props.handleFetchBooks();
    }
  };

  setupScrollListener = () => {
    const scrollContainer = this.scrollContainer.current;
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", this.handleScroll);
    }
  };

  cleanupScrollListener = () => {
    const scrollContainer = this.scrollContainer.current;
    if (scrollContainer) {
      scrollContainer.removeEventListener("scroll", this.handleScroll);
    }
  };

  handleScroll = () => {
    const scrollContainer = this.scrollContainer.current;
    if (!scrollContainer || this.state.isLoadingMore) return;

    const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
    // 当滚动到底部附近时触发加载更多
    if (scrollTop + clientHeight >= scrollHeight - 300) {
      this.loadMoreBooks();
    }
  };

  loadMoreBooks = () => {
    const { books } = this.handleBooks();
    const { displayedBooksCount } = this.state;

    if (displayedBooksCount >= books.length) {
      return; // 已经显示所有图书
    }

    this.setState({ isLoadingMore: true });
    this.props.handleLoadMore(true);
    // 异步加载更多书籍数据
    setTimeout(async () => {
      const newDisplayedBooksCount = Math.min(
        displayedBooksCount + getBookCountPerPage(),
        books.length
      );

      // 加载新增的书籍数据
      const newBooks = books.slice(displayedBooksCount, newDisplayedBooksCount);
      const newFullBooksData: Book[] = [];
      for (let i = 0; i < newBooks.length; i++) {
        const book = await DatabaseService.getRecord(newBooks[i].key, "books");
        if (book) {
          newFullBooksData.push(book);
        }
      }

      this.setState({
        displayedBooksCount: newDisplayedBooksCount,
        isLoadingMore: false,
        fullBooksData: [...this.state.fullBooksData, ...newFullBooksData],
      });
    }, 100);
  };

  handleKeyFilter = (items: any[], arr: string[]) => {
    let itemArr: any[] = [];
    arr.forEach((item) => {
      items.forEach((subItem: any) => {
        if (subItem.key === item) {
          itemArr.push(subItem);
        }
      });
    });
    return itemArr;
  };

  handleShelf(items: any, shelfTitle: string) {
    if (!shelfTitle) return items;
    let currentShelfTitle = shelfTitle;
    let currentShelfList = ConfigService.getMapConfig(
      currentShelfTitle,
      "shelfList"
    );
    let shelfItems = items.filter((item: { key: number }) => {
      return currentShelfList.indexOf(item.key) > -1;
    });
    return shelfItems;
  }

  //get the searched books according to the index
  handleIndexFilter = (items: any, arr: number[]) => {
    let itemArr: any[] = [];
    arr.forEach((item) => {
      items[item] && itemArr.push(items[item]);
    });
    return itemArr;
  };
  handleFilterShelfBook = (items: BookModel[]) => {
    return items.filter((item) => {
      return (
        ConfigService.getFromAllMapConfig(item.key, "shelfList").length === 0
      );
    });
  };
  handleCardScaleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const scale = parseFloat(e.target.value);
    this.setState({ cardScale: scale });
    ConfigService.setReaderConfig("cardScale", String(scale));
  };

  filterBooksByReadingStatus = (books: Book[], status: string): Book[] => {
    if (!status) return books;
    return books.filter((book) => {
      const record = ConfigService.getObjectConfig(
        book.key,
        "recordLocation",
        {}
      );
      const percentage: string =
        record && record.percentage ? record.percentage : "";
      if (status === "unread") {
        return !percentage || percentage === "0";
      } else if (status === "reading") {
        return percentage && percentage !== "0" && percentage !== "1";
      } else if (status === "finished") {
        return percentage === "1";
      }
      return true;
    });
  };

  filterBooksByFormat = (books: Book[], format: string): Book[] => {
    if (!format) return books;
    return books.filter((book) => {
      return book.format && book.format.toUpperCase() === format.toUpperCase();
    });
  };

  filterBooksByTag = (books: Book[], tags: string[]): Book[] => {
    if (!tags || tags.length === 0) return books;
    return books.filter((book) => {
      const bookTags = ConfigService.getObjectConfig(
        book.key,
        "bookTags",
        []
      ) as string[];
      return tags.some((tag) => bookTags.includes(tag));
    });
  };

  saveFilters = () => {
    ConfigService.setReaderConfig("readingStatusFilter", this.state.readingStatusFilter);
    ConfigService.setReaderConfig("formatFilter", this.state.formatFilter);
    ConfigService.setReaderConfig("tagFilter", JSON.stringify(this.state.tagFilter));
  };

  getAllBookFormats = (): string[] => {
    const formats = new Set<string>();
    this.state.fullBooksData.forEach((book) => {
      if (book.format) {
        formats.add(book.format.toUpperCase());
      }
    });
    return Array.from(formats).sort();
  };

  getAllBookTags = (): string[] => {
    const allTags = ConfigService.getAllListConfig("bookTags") || [];
    return allTags;
  };

  toggleTagFilter = (tag: string) => {
    const currentTags = [...this.state.tagFilter];
    const index = currentTags.indexOf(tag);
    if (index > -1) {
      currentTags.splice(index, 1);
    } else {
      currentTags.push(tag);
    }
    this.setState({ tagFilter: currentTags });
  };

  clearAllFilters = () => {
    this.setState({
      readingStatusFilter: "",
      formatFilter: "",
      tagFilter: [],
    });
  };

  renderBookList = (books: Book[], bookMode: string) => {
    if (books.length === 0 && !this.props.isSearch) {
      return <Redirect to="/manager/empty" />;
    }
    if (bookMode !== currentBookMode) {
      currentBookMode = bookMode;
    }

    // 使用状态中已加载的完整书籍数据，并按当前过滤后的 books 顺序/范围进行裁剪
    const filteredKeys = new Set(books.map((b) => b.key));
    const displayedBooks = this.props.isSearch
      ? books
      : this.state.fullBooksData.filter((b) => filteredKeys.has(b.key));

    return displayedBooks.map((item: BookModel, index: number) => {
      return this.props.viewMode === "list" ? (
        <BookListItem
          {...{
            key: index,
            book: item,
            isSelected: this.props.selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          }}
        />
      ) : this.props.viewMode === "card" ? (
        <BookCardItem
          {...{
            key: index,
            book: item,
            cardScale: this.state.cardScale,
            isSelected: this.props.selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          }}
        />
      ) : (
        <BookCoverItem
          {...{
            key: index,
            book: item,
            isSelected: this.props.selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          }}
        />
      );
    });
  };
  handleBooks = () => {
    let bookMode = this.props.isSearch
      ? "search"
      : this.props.shelfTitle
        ? "shelf"
        : this.props.mode === "favorite"
          ? "favorite"
          : this.state.isHideShelfBook
            ? "hide"
            : "home";
    let books =
      bookMode === "search"
        ? this.props.searchResults
        : bookMode === "shelf"
          ? this.handleShelf(this.props.books, this.props.shelfTitle)
          : bookMode === "favorite"
            ? this.handleKeyFilter(
                this.props.books,
                ConfigService.getAllListConfig("favoriteBooks")
              )
            : bookMode === "hide"
              ? this.handleFilterShelfBook(this.props.books)
              : this.props.books;
    if (this.state.readingStatusFilter) {
      books = this.filterBooksByReadingStatus(
        books,
        this.state.readingStatusFilter
      );
    }
    if (this.state.formatFilter) {
      books = this.filterBooksByFormat(books, this.state.formatFilter);
    }
    if (this.state.tagFilter && this.state.tagFilter.length > 0) {
      books = this.filterBooksByTag(books, this.state.tagFilter);
    }
    return {
      books,
      bookMode,
    };
  };

  hasActiveFilters = () => {
    return (
      this.state.readingStatusFilter !== "" ||
      this.state.formatFilter !== "" ||
      (this.state.tagFilter && this.state.tagFilter.length > 0)
    );
  };

  renderFilteredEmptyState = () => {
    return (
      <div
        className="filtered-empty-container"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "calc(100% - 80px)",
          color: "#666",
          textAlign: "center",
          padding: "40px",
        }}
      >
        <div style={{ fontSize: "48px", marginBottom: "20px" }}>🔍</div>
        <div style={{ fontSize: "18px", fontWeight: "bold", marginBottom: "10px" }}>
          <Trans>No matching books</Trans>
        </div>
        <div style={{ fontSize: "14px", marginBottom: "20px" }}>
          <Trans>Try adjusting your filters or clear all filters</Trans>
        </div>
        <span
          onClick={this.clearAllFilters}
          style={{
            cursor: "pointer",
            color: "#1976d2",
            textDecoration: "underline",
          }}
        >
          <Trans>Clear all filters</Trans>
        </span>
      </div>
    );
  };

  render() {
    const isOriginalEmpty = !this.props.books || !this.props.books[0];
    const isFavoriteModeEmpty = this.state.favoriteBooks === 0 && this.props.mode === "favorite";

    if (isFavoriteModeEmpty || (isOriginalEmpty && !this.hasActiveFilters())) {
      return <Redirect to="/manager/empty" />;
    }

    const { books, bookMode } = this.handleBooks();
    const hasFilters = this.hasActiveFilters();
    const formats = this.getAllBookFormats();
    const allTags = this.getAllBookTags();

    return (
      <>
        <div
          className="book-list-header"
          style={
            this.props.isCollapsed
              ? { width: "calc(100% - 70px)", left: "70px" }
              : {}
          }
        >
          <SelectBook />

          <div
            style={this.props.isSelectBook ? { display: "none" } : {}}
            className="book-list-header-right"
          >
            {this.props.viewMode === "card" && (
              <input
                type="range"
                min="0.6"
                max="2"
                step="0.05"
                value={this.state.cardScale}
                onChange={this.handleCardScaleChange}
                className="book-card-scale-slider"
                title="Adjust cover size"
              />
            )}
            <div className="book-list-total-page">
              <Trans i18nKey="Total books" count={books.length}>
                {"Total " + books.length + " books"}
              </Trans>
            </div>
            {hasFilters && (
              <span
                onClick={this.clearAllFilters}
                style={{
                  cursor: "pointer",
                  color: "#e53935",
                  marginRight: "10px",
                  fontSize: "13px",
                }}
              >
                <span className="icon-close"></span> <Trans>Clear filters</Trans>
              </span>
            )}
            {allTags.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  marginRight: "10px",
                  gap: "4px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#666", marginRight: "4px" }}>
                  <Trans>Tags</Trans>:
                </span>
                {allTags.map((tag) => (
                  <span
                    key={tag}
                    onClick={() => this.toggleTagFilter(tag)}
                    style={{
                      padding: "2px 8px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      fontSize: "12px",
                      backgroundColor:
                        this.state.tagFilter.indexOf(tag) > -1
                          ? "#1976d2"
                          : "#e0e0e0",
                      color:
                        this.state.tagFilter.indexOf(tag) > -1
                          ? "#fff"
                          : "#333",
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            {formats.length > 0 && (
              <select
                className="lang-setting-dropdown"
                value={this.state.formatFilter}
                onChange={(e) => {
                  this.setState({ formatFilter: e.target.value });
                }}
                style={{ marginRight: "10px", width: "80px", borderWidth: "0px" }}
              >
                <option value="" className="lang-setting-option">
                  {this.props.t("All formats") || "All formats"}
                </option>
                {formats.map((format) => (
                  <option key={format} value={format} className="lang-setting-option">
                    {format}
                  </option>
                ))}
              </select>
            )}
            <select
              className="lang-setting-dropdown"
              value={this.state.readingStatusFilter}
              onChange={(e) => {
                this.setState({ readingStatusFilter: e.target.value });
              }}
              style={{ marginRight: "10px", width: "70px", borderWidth: "0px" }}
            >
              <option value="" className="lang-setting-option">
                {this.props.t("AllStatus")}
              </option>
              <option value="unread" className="lang-setting-option">
                {this.props.t("UnreadStatus")}
              </option>
              <option value="reading" className="lang-setting-option">
                {this.props.t("ReadingStatus")}
              </option>
              <option value="finished" className="lang-setting-option">
                {this.props.t("FinishedStatus")}
              </option>
            </select>
            <ViewMode />
          </div>
        </div>
        <div
          className="book-list-container-parent"
          style={
            this.props.isCollapsed
              ? { width: "calc(100vw - 70px)", left: "70px" }
              : {}
          }
        >
          {books.length === 0 && hasFilters ? (
            this.renderFilteredEmptyState()
          ) : (
            <div className="book-list-container">
              <ul
                className="book-list-item-box"
                ref={this.scrollContainer}
                style={
                  { "--card-scale": this.state.cardScale } as React.CSSProperties
                }
              >
                {this.renderBookList(books, bookMode)}
              </ul>
            </div>
          )}
        </div>
      </>
    );
  }
}

export default withRouter(BookList as any);
