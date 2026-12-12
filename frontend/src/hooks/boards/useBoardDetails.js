import { useEffect, useReducer, useState } from 'react';
import { fetchBoard } from '../../services/boards/notoliApiClient';

export default function useBoardDetails(boardId) {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [revision, refresh] = useReducer((n) => n + 1, 0);

  useEffect(() => {
    let ignore = false;
    fetchBoard(boardId).then(
      (data) => {
        if (ignore) return;
        setBoard(data);
        setError('');
      },
      (err) => {
        if (ignore) return;
        setError(err.message);
      },
    );
    return () => {
      ignore = true;
    };
  }, [boardId, revision]);

  const roster = { members: error ? null : board?.eligible_assignees, error };
  return { board, roster, refresh };
}
