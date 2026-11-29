import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Something unexpected happened. Please refresh and try again.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          friendly =
            'Daily database quota has been reached. Please try again tomorrow.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'Access was denied for this action. Please sign in with the authorized host account or try again.';
        }
      }
    } catch {
      if (error.message.toLowerCase().includes('quota exceeded')) {
        friendly =
          'Daily database quota has been reached. Please try again tomorrow.';
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Application error boundary caught:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="eb-wrap" role="alert">
          <div className="eb-card">
            <span className="tag">Clarity Within</span>
            <h2>Let&apos;s pause and reset</h2>
            <p className="sub">{this.state.message}</p>
            <div className="eb-actions">
              <button
                type="button"
                className="btn"
                onClick={this.handleReset}
              >
                Try again
              </button>
              <button
                type="button"
                className="btn alt"
                onClick={() => window.location.reload()}
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
