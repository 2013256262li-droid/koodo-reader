import { connect } from "react-redux";
import {
  handleTagDialog,
  handleSelectBook,
  handleSelectedBooks,
  handleFetchBooks,
} from "../../../store/actions";
import { stateType } from "../../../store";
import { withTranslation } from "react-i18next";
import TagDialog from "./component";

const mapStateToProps = (state: stateType) => {
  return {
    selectedBooks: state.manager.selectedBooks,
    isSelectBook: state.manager.isSelectBook,
  };
};
const actionCreator = {
  handleTagDialog,
  handleSelectBook,
  handleSelectedBooks,
  handleFetchBooks,
};
export default connect(
  mapStateToProps,
  actionCreator
)(withTranslation()(TagDialog as any) as any);
