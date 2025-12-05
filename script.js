// Language support
const translations = {
    en: {
        title: "🎭 Text to Meme Converter",
        subtitle: "Enter any text and discover hilarious memes!",
        placeholder: "Enter text to find memes (e.g., 'success', 'fail', 'happy')...",
        searchBtn: "🔍 Search Memes",
        loading: "Finding the perfect memes...",
        errorEmpty: "Please enter some text to search for memes!",
        errorFailed: "Failed to search memes. Please try again later.",
        noResults: "No memes found. Try different keywords like 'success', 'fail', 'happy', 'sad', etc.",
        downloadMeme: "⬇️ Download Meme"
    },
    hi: {
        title: "🎭 टेक्स्ट टू मीम कन्वर्टर",
        subtitle: "कोई भी टेक्स्ट दर्ज करें और मजेदार मीम खोजें!",
        placeholder: "मीम खोजने के लिए टेक्स्ट दर्ज करें (जैसे, 'सफलता', 'असफल', 'खुश')...",
        searchBtn: "🔍 मीम खोजें",
        loading: "सही मीम ढूंढ रहे हैं...",
        errorEmpty: "कृपया मीम खोजने के लिए कुछ टेक्स्ट दर्ज करें!",
        errorFailed: "मीम खोजने में विफल। कृपया बाद में पुनः प्रयास करें।",
        noResults: "कोई मीम नहीं मिला। 'सफलता', 'असफल', 'खुश', 'उदास' जैसे अलग कीवर्ड आज़माएं।",
        downloadMeme: "⬇️ मीम डाउनलोड करें"
    }
};

// Current language
let currentLang = localStorage.getItem('memeLang') || 'en';

// News-related keywords to filter out (in both languages)
const newsKeywords = [
    // English
    'news', 'breaking', 'update', 'report', 'politics', 'election', 'government',
    'official', 'announcement', 'press', 'media', 'journalist', 'breaking news',
    'headline', 'article', 'story', 'coverage', 'live', 'breaking news',
    // Hindi
    'समाचार', 'खबर', 'राजनीति', 'चुनाव', 'सरकार', 'घोषणा', 'प्रेस', 'मीडिया'
];

// Meme-specific subreddits (funny and sarcastic memes)
const memeSubreddits = [
    'dankmemes',
    'memes',
    'funny',
    'IndianDankMemes',  // Hindi memes
    'IndianMemeTemplates',
    'DesiMemeCentral',
    'MumbaiIndians',
    'wholesomememes',
    'PrequelMemes',
    'AdviceAnimals',
    'MemeEconomy',
    'ComedyCemetery',
    'terriblefacebookmemes',
    'okbuddyretard',
    'me_irl',
    'MemeTemplatesOfficial'
];

// Translate text based on current language
function t(key) {
    return translations[currentLang][key] || translations.en[key];
}

// Update UI text based on current language
function updateUIText() {
    document.querySelector('header h1').textContent = t('title');
    document.querySelector('header p').textContent = t('subtitle');
    document.getElementById('memeSearch').placeholder = t('placeholder');
    document.getElementById('searchBtn').innerHTML = `<span>🔍</span> ${t('searchBtn')}`;
    document.querySelector('#loading p').textContent = t('loading');
}

// Check if content is news-related
function isNewsRelated(text) {
    const lowerText = text.toLowerCase();
    return newsKeywords.some(keyword => lowerText.includes(keyword.toLowerCase()));
}

// Search memes from multiple sources
async function searchMemes() {
    const searchInput = document.getElementById('memeSearch');
    const searchText = searchInput.value.trim();
    
    if (!searchText) {
        showError(t('errorEmpty'));
        return;
    }

    // Show loading
    showLoading(true);
    hideError();
    clearResults();

    try {
        const allMemes = [];
        
        // Strategy 1: Search specific meme subreddits
        const subredditPromises = memeSubreddits.map(subreddit => 
            searchRedditSubreddit(subreddit, searchText)
        );
        
        // Strategy 2: Broad Reddit search across all meme-related subreddits
        const broadRedditPromise = searchRedditBroad(searchText);
        
        // Strategy 3: Search Reddit without subreddit restriction (broader)
        const generalRedditPromise = searchRedditGeneral(searchText);
        
        // Strategy 4: Search Giphy for memes
        const giphyPromise = searchGiphy(searchText);
        
        // Execute all searches in parallel
        const allPromises = [
            ...subredditPromises,
            broadRedditPromise,
            generalRedditPromise,
            giphyPromise
        ];
        
        const results = await Promise.allSettled(allPromises);
        
        results.forEach(result => {
            if (result.status === 'fulfilled' && result.value && Array.isArray(result.value)) {
                allMemes.push(...result.value);
            }
        });

        // Filter out news-related content and duplicates
        let filteredMemes = filterMemes(allMemes);
        
        // If we have very few results and search text contains Hindi/Indian keywords, get popular Indian memes
        if (filteredMemes.length < 5) {
            const hasIndianKeywords = /[\u0900-\u097F]|bhai|public|yaar|desi|indian/i.test(searchText);
            if (hasIndianKeywords) {
                const popularMemes = await getPopularIndianMemes();
                filteredMemes = filterMemes([...filteredMemes, ...popularMemes]);
            }
        }
        
        if (filteredMemes.length > 0) {
            displayMemes(filteredMemes.slice(0, 30)); // Show top 30 results
        } else {
            showNoResults();
        }
    } catch (error) {
        console.error('Error searching memes:', error);
        showError(t('errorFailed'));
    } finally {
        showLoading(false);
    }
}

// Search a specific Reddit subreddit
async function searchRedditSubreddit(subreddit, searchText) {
    try {
        const redditUrl = `https://www.reddit.com/r/${subreddit}/search.json?q=${encodeURIComponent(searchText)}&limit=10&sort=hot&restrict_sr=1`;
        
        const response = await fetch(redditUrl);
        const data = await response.json();
        
        if (data.data && data.data.children) {
            return data.data.children
                .filter(post => {
                    // Only get image posts
                    const isImage = post.data.post_hint === 'image' || 
                                   post.data.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ||
                                   post.data.url.includes('i.redd.it') ||
                                   post.data.url.includes('imgur.com');
                    
                    // Filter out news-related content
                    const title = post.data.title || '';
                    const notNews = !isNewsRelated(title);
                    
                    return isImage && notNews;
                })
                .map(post => ({
                    id: post.data.id,
                    name: post.data.title,
                    url: post.data.url,
                    subreddit: subreddit,
                    score: post.data.score || 0
                }));
        }
        return [];
    } catch (error) {
        console.error(`Error searching ${subreddit}:`, error);
        return [];
    }
}

// Broad Reddit search across multiple meme subreddits at once
async function searchRedditBroad(searchText) {
    try {
        // Search across all meme subreddits combined
        const subredditsList = memeSubreddits.join('+');
        const redditUrl = `https://www.reddit.com/r/${subredditsList}/search.json?q=${encodeURIComponent(searchText)}&limit=25&sort=hot&restrict_sr=1`;
        
        const response = await fetch(redditUrl);
        const data = await response.json();
        
        if (data.data && data.data.children) {
            return data.data.children
                .filter(post => {
                    const isImage = post.data.post_hint === 'image' || 
                                   post.data.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ||
                                   post.data.url.includes('i.redd.it') ||
                                   post.data.url.includes('imgur.com');
                    
                    const title = post.data.title || '';
                    const notNews = !isNewsRelated(title);
                    
                    return isImage && notNews;
                })
                .map(post => ({
                    id: post.data.id,
                    name: post.data.title,
                    url: post.data.url,
                    subreddit: post.data.subreddit || 'memes',
                    score: post.data.score || 0
                }));
        }
        return [];
    } catch (error) {
        console.error('Error in broad Reddit search:', error);
        return [];
    }
}

// General Reddit search (not restricted to specific subreddits)
async function searchRedditGeneral(searchText) {
    try {
        // Search all of Reddit for memes
        const redditUrl = `https://www.reddit.com/search.json?q=${encodeURIComponent(searchText + ' meme')}&limit=20&sort=hot&type=link`;
        
        const response = await fetch(redditUrl);
        const data = await response.json();
        
        if (data.data && data.data.children) {
            return data.data.children
                .filter(post => {
                    // Check if it's from a meme-related subreddit or has meme in title
                    const subreddit = (post.data.subreddit || '').toLowerCase();
                    const title = (post.data.title || '').toLowerCase();
                    const isMemeSubreddit = memeSubreddits.some(sub => subreddit.includes(sub.toLowerCase())) ||
                                          subreddit.includes('meme') ||
                                          subreddit.includes('dank') ||
                                          subreddit.includes('funny');
                    
                    const isImage = post.data.post_hint === 'image' || 
                                   post.data.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ||
                                   post.data.url.includes('i.redd.it') ||
                                   post.data.url.includes('imgur.com');
                    
                    const notNews = !isNewsRelated(post.data.title || '');
                    
                    return (isMemeSubreddit || title.includes('meme')) && isImage && notNews;
                })
                .map(post => ({
                    id: post.data.id,
                    name: post.data.title,
                    url: post.data.url,
                    subreddit: post.data.subreddit || 'reddit',
                    score: post.data.score || 0
                }));
        }
        return [];
    } catch (error) {
        console.error('Error in general Reddit search:', error);
        return [];
    }
}

// Search Giphy for memes
async function searchGiphy(searchText) {
    try {
        // Using Giphy's public API (no key required for basic searches)
        // Note: Giphy has rate limits, but works for basic searches
        const giphyUrl = `https://api.giphy.com/v1/gifs/search?api_key=dc6zaTOxFJmzC&q=${encodeURIComponent(searchText + ' meme')}&limit=20&rating=pg-13`;
        
        const response = await fetch(giphyUrl);
        const data = await response.json();
        
        if (data.data && Array.isArray(data.data)) {
            return data.data
                .filter(gif => gif.images && gif.images.original)
                .map(gif => ({
                    id: gif.id,
                    name: gif.title || searchText,
                    url: gif.images.original.url || gif.images.fixed_height.url,
                    subreddit: 'giphy',
                    score: parseInt(gif.rating) || 0
                }));
        }
        return [];
    } catch (error) {
        console.error('Error searching Giphy:', error);
        return [];
    }
}

// Get popular memes from Indian subreddits (fallback when search returns few results)
async function getPopularIndianMemes() {
    try {
        const indianSubreddits = ['IndianDankMemes', 'IndianMemeTemplates', 'DesiMemeCentral'];
        const allMemes = [];
        
        for (const subreddit of indianSubreddits) {
            try {
                const redditUrl = `https://www.reddit.com/r/${subreddit}/hot.json?limit=15`;
                const response = await fetch(redditUrl);
                const data = await response.json();
                
                if (data.data && data.data.children) {
                    const memes = data.data.children
                        .filter(post => {
                            const isImage = post.data.post_hint === 'image' || 
                                         post.data.url.match(/\.(jpg|jpeg|png|gif|webp)$/i) ||
                                         post.data.url.includes('i.redd.it') ||
                                         post.data.url.includes('imgur.com');
                            const notNews = !isNewsRelated(post.data.title || '');
                            return isImage && notNews;
                        })
                        .map(post => ({
                            id: post.data.id,
                            name: post.data.title,
                            url: post.data.url,
                            subreddit: subreddit,
                            score: post.data.score || 0
                        }));
                    allMemes.push(...memes);
                }
            } catch (error) {
                console.error(`Error fetching from ${subreddit}:`, error);
            }
        }
        
        return allMemes;
    } catch (error) {
        console.error('Error getting popular Indian memes:', error);
        return [];
    }
}

// Filter memes: remove duplicates and sort by score
function filterMemes(memes) {
    // Remove duplicates based on URL
    const seen = new Set();
    const unique = memes.filter(meme => {
        if (seen.has(meme.url)) {
            return false;
        }
        seen.add(meme.url);
        return true;
    });
    
    // Sort by score (upvotes) - funnier memes usually have more upvotes
    return unique.sort((a, b) => b.score - a.score);
}

// Download meme function
async function downloadMeme(url, name, buttonElement) {
    // Disable button during download
    if (buttonElement) {
        buttonElement.disabled = true;
        buttonElement.textContent = currentLang === 'hi' ? '⬇️ डाउनलोड हो रहा है...' : '⬇️ Downloading...';
    }

    try {
        // Use CORS proxy for images that might have CORS restrictions
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
        
        // Try direct fetch first, fallback to proxy if needed
        let response;
        try {
            response = await fetch(url, { mode: 'cors' });
            if (!response.ok) throw new Error('Direct fetch failed');
        } catch (error) {
            // Fallback to proxy
            response = await fetch(proxyUrl);
        }
        
        const blob = await response.blob();
        
        // Create a temporary URL for the blob
        const blobUrl = window.URL.createObjectURL(blob);
        
        // Create a temporary anchor element to trigger download
        const link = document.createElement('a');
        link.href = blobUrl;
        
        // Get file extension from URL or default to jpg
        const urlExtension = url.match(/\.(jpg|jpeg|png|gif|webp)$/i);
        const extension = urlExtension ? urlExtension[1].toLowerCase() : 'jpg';
        
        // Clean the filename (remove special characters)
        const cleanName = name.replace(/[^a-z0-9\s]/gi, '_').replace(/\s+/g, '_').substring(0, 50);
        link.download = `meme_${cleanName}.${extension}`;
        
        // Trigger download
        document.body.appendChild(link);
        link.click();
        
        // Clean up
        setTimeout(() => {
            document.body.removeChild(link);
            window.URL.revokeObjectURL(blobUrl);
        }, 100);
        
    } catch (error) {
        console.error('Error downloading meme:', error);
        // Fallback: open in new tab if download fails
        window.open(url, '_blank');
    } finally {
        // Re-enable button
        if (buttonElement) {
            buttonElement.disabled = false;
            buttonElement.textContent = t('downloadMeme');
        }
    }
}

// Display memes in the results section
function displayMemes(memes) {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = '';

    if (memes.length === 0) {
        showNoResults();
        return;
    }

    memes.forEach((meme, index) => {
        const memeCard = document.createElement('div');
        memeCard.className = 'meme-card';
        memeCard.style.animationDelay = `${index * 0.05}s`;

        const downloadBtn = document.createElement('button');
        downloadBtn.className = 'download-btn';
        downloadBtn.textContent = t('downloadMeme');
        downloadBtn.onclick = () => downloadMeme(meme.url, meme.name, downloadBtn);

        memeCard.innerHTML = `
            <img src="${meme.url}" alt="${meme.name}" class="meme-image" loading="lazy" onerror="this.src='https://via.placeholder.com/300x250?text=Meme+Not+Available'">
            <div class="meme-info">
                <div class="meme-title">${meme.name}</div>
                <div class="meme-meta">
                    <span class="meme-subreddit">r/${meme.subreddit}</span>
                </div>
            </div>
        `;

        // Add download button to meme-info
        const memeInfo = memeCard.querySelector('.meme-info');
        memeInfo.appendChild(downloadBtn);

        resultsDiv.appendChild(memeCard);
    });
}

// Show loading indicator
function showLoading(show) {
    const loadingDiv = document.getElementById('loading');
    if (show) {
        loadingDiv.classList.remove('hidden');
    } else {
        loadingDiv.classList.add('hidden');
    }
}

// Show error message
function showError(message) {
    const errorDiv = document.getElementById('error');
    errorDiv.textContent = message;
    errorDiv.classList.remove('hidden');
}

// Hide error message
function hideError() {
    const errorDiv = document.getElementById('error');
    errorDiv.classList.add('hidden');
}

// Clear results
function clearResults() {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = '';
}

// Show no results message
function showNoResults() {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = `<div class="no-results">${t('noResults')}</div>`;
}

// Switch language
function switchLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('memeLang', lang);
    document.documentElement.lang = lang;
    updateUIText();
    
    // Update language buttons
    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`.lang-btn[data-lang="${lang}"]`).classList.add('active');
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', function() {
    const searchInput = document.getElementById('memeSearch');
    
    // Enter key to trigger search
    searchInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            searchMemes();
        }
    });

    // Language switcher buttons
    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            switchLanguage(this.dataset.lang);
        });
    });

    // Set initial language
    document.documentElement.lang = currentLang;
    updateUIText();
    document.querySelector(`.lang-btn[data-lang="${currentLang}"]`).classList.add('active');
});
