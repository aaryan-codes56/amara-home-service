import { Component } from 'react';

/** Without this, one rendering error would leave a blank page. */
export default class CrashScreen extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="wrap page" role="alert">
        <h1>This page stopped working</h1>
        <p>Nothing you saved is lost. Reload to carry on.</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
