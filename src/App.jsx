import { useState, useEffect, useCallback } from 'react'
import './App.css'

// デバウンス用カスタムフック
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])

  return debouncedValue
}

// 時刻フォーマット（Unix timestamp → HH:MM）
function formatTime(timestamp, timezone) {
  const date = new Date((timestamp + timezone) * 1000)
  return date.toISOString().slice(11, 16)
}

// 日付フォーマット（予報用）
function formatDate(timestamp) {
  const date = new Date(timestamp * 1000)
  const days = ['日', '月', '火', '水', '木', '金', '土']
  return `${date.getMonth() + 1}/${date.getDate()}(${days[date.getDay()]})`
}

// 時間フォーマット（3時間予報用）
function formatHour(timestamp) {
  const date = new Date(timestamp * 1000)
  return `${date.getHours()}:00`
}

function App() {
  const [city, setCity] = useState('')
  const [weather, setWeather] = useState(null)
  const [forecast, setForecast] = useState(null)
  const [hourlyForecast, setHourlyForecast] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [favorites, setFavorites] = useState([])

  const debouncedCity = useDebounce(city, 500)
  const API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY || ''

  // お気に入りをlocalStorageから読み込み
  useEffect(() => {
    const saved = localStorage.getItem('weatherFavorites')
    if (saved) {
      try {
        setFavorites(JSON.parse(saved))
      } catch (e) {
        console.error('Failed to load favorites')
      }
    }
  }, [])

  // お気に入りをlocalStorageに保存
  useEffect(() => {
    localStorage.setItem('weatherFavorites', JSON.stringify(favorites))
  }, [favorites])

  // 天気情報を取得
  const fetchWeather = useCallback(async (searchCity) => {
    const targetCity = searchCity || city
    if (!targetCity.trim()) {
      setError({ message: '都市名を入力してください', type: 'warning' })
      return
    }

    if (!API_KEY) {
      setError({
        message: 'APIキーが設定されていません',
        hint: '.envファイルにVITE_OPENWEATHER_API_KEYを設定してください',
        type: 'config'
      })
      return
    }

    setLoading(true)
    setError(null)

    try {
      // 現在の天気を取得
      const weatherRes = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(targetCity)}&appid=${API_KEY}&units=metric&lang=ja`
      )

      if (!weatherRes.ok) {
        handleApiError(weatherRes.status, targetCity)
        return
      }

      const weatherData = await weatherRes.json()
      setWeather(weatherData)

      // 5日間予報を取得
      const forecastRes = await fetch(
        `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(targetCity)}&appid=${API_KEY}&units=metric&lang=ja`
      )

      if (forecastRes.ok) {
        const forecastData = await forecastRes.json()
        // 3時間ごとの予報（24時間分 = 8件）
        setHourlyForecast(forecastData.list.slice(0, 8))
        // 1日1件に絞る（12:00のデータを優先）
        const dailyForecast = processForecast(forecastData.list)
        setForecast(dailyForecast)
      }

    } catch (err) {
      setError({
        message: '通信エラーが発生しました',
        hint: 'インターネット接続を確認してください',
        type: 'network'
      })
    } finally {
      setLoading(false)
    }
  }, [city, API_KEY])

  // APIエラーハンドリング
  const handleApiError = (status, targetCity) => {
    setLoading(false)
    switch (status) {
      case 404:
        setError({
          message: `「${targetCity}」が見つかりませんでした`,
          hint: '都市名のスペルを確認するか、英語で入力してみてください',
          type: 'not_found'
        })
        break
      case 401:
        setError({
          message: 'APIキーが無効です',
          hint: 'OpenWeatherMapでAPIキーを確認してください',
          type: 'auth'
        })
        break
      case 429:
        setError({
          message: 'リクエスト制限に達しました',
          hint: 'しばらく待ってから再度お試しください',
          type: 'rate_limit'
        })
        break
      default:
        setError({
          message: '天気情報の取得に失敗しました',
          hint: 'しばらく待ってから再度お試しください',
          type: 'unknown'
        })
    }
  }

  // 5日間予報を1日1件に処理
  const processForecast = (list) => {
    const daily = {}
    list.forEach(item => {
      const date = item.dt_txt.split(' ')[0]
      const hour = parseInt(item.dt_txt.split(' ')[1].split(':')[0])
      // 12時のデータを優先、なければ最初のデータ
      if (!daily[date] || hour === 12) {
        daily[date] = item
      }
    })
    return Object.values(daily).slice(0, 5)
  }

  // フォーム送信
  const handleSubmit = (e) => {
    e.preventDefault()
    fetchWeather()
  }

  // お気に入り追加
  const addFavorite = () => {
    if (weather && !favorites.includes(weather.name)) {
      setFavorites([...favorites, weather.name])
    }
  }

  // お気に入り削除
  const removeFavorite = (cityName) => {
    setFavorites(favorites.filter(f => f !== cityName))
  }

  // お気に入りから検索
  const searchFavorite = (cityName) => {
    setCity(cityName)
    fetchWeather(cityName)
  }

  // 現在の都市がお気に入りかどうか
  const isFavorite = weather && favorites.includes(weather.name)

  // 天気アイコンURL
  const getWeatherIcon = (iconCode) => {
    return `https://openweathermap.org/img/wn/${iconCode}@2x.png`
  }

  return (
    <div className="app">
      <h1>天気予報アプリ</h1>

      {/* お気に入り都市 */}
      {favorites.length > 0 && (
        <div className="favorites">
          <span className="favorites-label">お気に入り:</span>
          <div className="favorites-list">
            {favorites.map(fav => (
              <div key={fav} className="favorite-item">
                <button
                  className="favorite-btn"
                  onClick={() => searchFavorite(fav)}
                >
                  {fav}
                </button>
                <button
                  className="favorite-remove"
                  onClick={() => removeFavorite(fav)}
                  aria-label={`${fav}を削除`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 検索フォーム */}
      <form onSubmit={handleSubmit} className="search-form">
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="都市名を入力 (例: Tokyo, London, 大阪)"
          className="search-input"
        />
        <button type="submit" className="search-button" disabled={loading}>
          {loading ? (
            <span className="loading-spinner"></span>
          ) : (
            '検索'
          )}
        </button>
      </form>

      {/* エラーメッセージ */}
      {error && (
        <div className={`error error-${error.type}`}>
          <div className="error-message">{error.message}</div>
          {error.hint && <div className="error-hint">{error.hint}</div>}
        </div>
      )}

      {/* 現在の天気 */}
      {weather && (
        <div className="weather-card">
          <div className="card-header">
            <h2 className="city-name">
              {weather.name}, {weather.sys.country}
            </h2>
            <button
              className={`favorite-toggle ${isFavorite ? 'is-favorite' : ''}`}
              onClick={isFavorite ? () => removeFavorite(weather.name) : addFavorite}
              aria-label={isFavorite ? 'お気に入りから削除' : 'お気に入りに追加'}
            >
              {isFavorite ? '★' : '☆'}
            </button>
          </div>

          <div className="weather-main">
            <img
              src={getWeatherIcon(weather.weather[0].icon)}
              alt={weather.weather[0].description}
              className="weather-icon"
            />
            <div className="temperature">
              {Math.round(weather.main.temp)}°C
            </div>
          </div>

          <p className="weather-description">
            {weather.weather[0].description}
          </p>

          {/* 詳細情報グリッド */}
          <div className="weather-details">
            <div className="detail-item">
              <span className="detail-label">体感温度</span>
              <span className="detail-value">{Math.round(weather.main.feels_like)}°C</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">湿度</span>
              <span className="detail-value">{weather.main.humidity}%</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">風速</span>
              <span className="detail-value">{weather.wind.speed} m/s</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">気圧</span>
              <span className="detail-value">{weather.main.pressure} hPa</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">視程</span>
              <span className="detail-value">{(weather.visibility / 1000).toFixed(1)} km</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">雲量</span>
              <span className="detail-value">{weather.clouds.all}%</span>
            </div>
          </div>

          {/* 日の出・日の入り */}
          <div className="sun-times">
            <div className="sun-item">
              <span className="sun-icon">🌅</span>
              <span className="sun-label">日の出</span>
              <span className="sun-value">{formatTime(weather.sys.sunrise, weather.timezone)}</span>
            </div>
            <div className="sun-item">
              <span className="sun-icon">🌇</span>
              <span className="sun-label">日の入り</span>
              <span className="sun-value">{formatTime(weather.sys.sunset, weather.timezone)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3時間ごとの予報 */}
      {hourlyForecast && hourlyForecast.length > 0 && (
        <div className="hourly-section">
          <h3 className="section-title">3時間ごとの予報</h3>
          <div className="hourly-list">
            {hourlyForecast.map((item, index) => (
              <div key={index} className="hourly-item">
                <div className="hourly-time">{formatHour(item.dt)}</div>
                <img
                  src={getWeatherIcon(item.weather[0].icon)}
                  alt={item.weather[0].description}
                  className="hourly-icon"
                />
                <div className="hourly-temp">{Math.round(item.main.temp)}°</div>
                <div className="hourly-details">
                  <span className="hourly-humidity">💧{item.main.humidity}%</span>
                  <span className="hourly-wind">💨{item.wind.speed}m/s</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5日間予報 */}
      {forecast && forecast.length > 0 && (
        <div className="forecast-section">
          <h3 className="forecast-title">5日間の予報</h3>
          <div className="forecast-list">
            {forecast.map((item, index) => (
              <div key={index} className="forecast-item">
                <div className="forecast-date">{formatDate(item.dt)}</div>
                <img
                  src={getWeatherIcon(item.weather[0].icon)}
                  alt={item.weather[0].description}
                  className="forecast-icon"
                />
                <div className="forecast-temp">
                  <span className="temp-high">{Math.round(item.main.temp_max)}°</span>
                  <span className="temp-low">{Math.round(item.main.temp_min)}°</span>
                </div>
                <div className="forecast-desc">{item.weather[0].description}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* フッター */}
      {!weather && (
        <p className="api-note">
          都市名を入力して天気を検索してください
        </p>
      )}
    </div>
  )
}

export default App
